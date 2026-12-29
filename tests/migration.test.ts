// Runs the real SQL files on an in-memory PostgreSQL (PGlite) and checks access rules,
// the stored factor snapshot and that SQL and TypeScript calculate the same value.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp';
import { calculateCo2, type EmissionFactor } from '../src/utils/calculations';

const sql = (name: string) => readFileSync(new URL(`../supabase/${name}`, import.meta.url), 'utf8');
const ALICE = '00000000-0000-0000-0000-00000000000a';
const BOB = '00000000-0000-0000-0000-00000000000b';
const COMPANY = '10000000-0000-0000-0000-000000000001';
let db: PGlite;
let oldEntryId: string;

const as = async <T>(user: string, run: () => Promise<T>) => {
    await db.exec(`set role authenticated; set request.uid = '${user}';`);
    try { return await run(); } finally { await db.exec('reset role;'); }
};
const factorId = async (code: string) =>
    (await db.query<{ id: number }>('select id from emission_factors where code = $1', [code])).rows[0].id;
const insert = (factor: number, quantity: number, month: number) => db.query<{ id: string }>(
    `insert into emission_entries (company_id, factor_id, quantity, calculated_co2e, scope_type, period_year, period_month)
     values ($1, $2, $3, 999, 'scope3', 2026, $4) returning id`, [COMPANY, factor, quantity, month]);

beforeAll(async () => {
    db = new PGlite({ extensions: { uuid_ossp } });
    await db.exec(`
        create extension "uuid-ossp";
        create role anon; create role authenticated; create role service_role;
        create schema auth; create table auth.users (id uuid primary key);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
        grant usage on schema auth, public to authenticated;
    `);
    await db.exec(sql('schema.sql'));
    await db.exec(sql('seed.sql'));
    await db.exec(`
        insert into auth.users values ('${ALICE}'), ('${BOB}');
        insert into profiles values ('${ALICE}', 'Alice', 'consultant'), ('${BOB}', 'Bob', 'consultant');
        insert into companies (id, name, consultant_id) values ('${COMPANY}', 'Deneme', '${ALICE}');
    `);
    await db.exec(sql('scope_and_period_updates.sql'));
    oldEntryId = (await db.query<{ id: string }>(`
        insert into emission_entries (company_id, factor_id, quantity, calculated_co2e, scope_type, period_year, period_month)
        select '${COMPANY}', id, 1000, 2, 'scope1', 2026, 1 from emission_factors where source_name = 'Doğalgaz' returning id`)).rows[0].id;
    await db.exec(sql('factor_sources_and_entry_snapshot.sql'));
    await db.exec(sql('factor_sources_and_entry_snapshot.sql')); // must be safe to re-run
}, 60_000);

describe('veritabanı güncellemesi', () => {
    it('eski kaydın değerini değiştirmez ve ona kaynak uydurmaz', async () => {
        const { rows } = await db.query('select calculated_co2e, factor_publication from emission_entries where id = $1', [oldEntryId]);
        expect(rows[0]).toEqual({ calculated_co2e: 2, factor_publication: null });
    });

    it('yalnızca kaynaklı faktörleri aktif eder', async () => {
        const { rows } = await db.query<{ n: number }>(`select count(*)::int n from emission_factors
            where is_active and (source_publication is null or source_url is null or year is null)`);
        expect(rows[0].n).toBe(0);
        await expect(db.exec(`update emission_factors set is_active = true where source_name = 'Giden Kargolar'`)).rejects.toThrow();
    });

    it('her aktif faktör için SQL ve TypeScript aynı sonucu verir', async () => {
        const { rows } = await db.query<EmissionFactor>('select * from emission_factors where is_active');
        expect(rows).toHaveLength(18);
        await as(ALICE, async () => {
            for (const factor of rows) {
                await insert(factor.id, 1234.5, 12);
                const saved = await db.query<{ calculated_co2e: number; scope_type: string; factor_year: number }>(
                    'select * from emission_entries where factor_id = $1 and period_month = 12', [factor.id]);
                expect(saved.rows[0].calculated_co2e).toBeCloseTo(calculateCo2(1234.5, factor), 10);
                expect(saved.rows[0].scope_type).toBe(factor.scope_type);
                expect(saved.rows[0].factor_year).toBe(factor.year);
            }
        });
    });

    it('danışman kendi kaydını günceller, başkası dokunamaz', async () => {
        const gas = await factorId('ukghg-2026-dogalgaz');
        const id = (await as(ALICE, () => insert(gas, 100, 2))).rows[0].id;
        const update = () => db.query('update emission_entries set quantity = 200 where id = $1 returning calculated_co2e', [id]);
        expect((await as(BOB, update)).rows).toHaveLength(0);
        expect((await as(ALICE, update)).rows[0]).toEqual({ calculated_co2e: expect.closeTo(0.409974, 9) });
        await expect(as(BOB, () => insert(gas, 100, 3))).rejects.toThrow(/row-level security/);
    });

    it('kaynaksız faktörü ve geçersiz miktarı reddeder', async () => {
        const old = (await db.query<{ id: number }>(`select id from emission_factors where source_name = 'Giden Kargolar'`)).rows[0].id;
        await expect(as(ALICE, () => insert(old, 5, 4))).rejects.toThrow(/doğrulanmış kaynağı yok/);
        const gas = await factorId('ukghg-2026-dogalgaz');
        await expect(as(ALICE, () => insert(gas, 0, 4))).rejects.toThrow(/sıfırdan büyük/);
    });

    it('faktör sonradan değişse de kayıt kullanılan değeri saklar', async () => {
        const water = await factorId('ukghg-2026-su');
        await as(ALICE, () => insert(water, 1000, 5));
        await db.query('update emission_factors set factor_value = 9 where id = $1', [water]);
        const { rows } = await db.query('select factor_value, calculated_co2e from emission_entries where factor_id = $1 and period_month = 5', [water]);
        expect(rows[0]).toEqual({ factor_value: 0.1913, calculated_co2e: expect.closeTo(0.1913, 10) });
        await db.query('update emission_factors set factor_value = 0.1913 where id = $1', [water]);
    });
});
