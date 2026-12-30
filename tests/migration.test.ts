// Runs the real SQL files on an in-memory PostgreSQL (PGlite) and checks access rules,
// the stored factor snapshot and that SQL and TypeScript calculate the same value.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp';
import { calculateCo2, suggestFactor, type EmissionFactor } from '../src/utils/calculations';

const sql = (name: string) => readFileSync(new URL(`../supabase/${name}`, import.meta.url), 'utf8');
const ALICE = '00000000-0000-0000-0000-00000000000a';
const BOB = '00000000-0000-0000-0000-00000000000b';
const COMPANY = '10000000-0000-0000-0000-000000000001';
let db: PGlite;
let oldEntryId: string;
let ukEntryId: string;

const as = async <T>(user: string, run: () => Promise<T>) => {
    await db.exec(`set role authenticated; set request.uid = '${user}';`);
    try { return await run(); } finally { await db.exec('reset role;'); }
};
const factorId = async (code: string) =>
    (await db.query<{ id: number }>('select id from emission_factors where code = $1', [code])).rows[0].id;
type Factor = { value: number | null; unit: string; basis: string; publication: string | null; year: number | null };
const insertWith = (source: number, quantity: number, month: number, f: Factor) => db.query<Record<string, unknown>>(
    `insert into emission_entries (company_id, factor_id, quantity, calculated_co2e, scope_type, period_year, period_month,
        factor_value, factor_unit, factor_basis, factor_publication, factor_year)
     values ($1, $2, $3, 999, 'scope3', 2026, $4, $5, $6, $7, $8, $9) returning *`,
    [COMPANY, source, quantity, month, f.value, f.unit, f.basis, f.publication, f.year]);
const manual: Factor = { value: 0.6, unit: 'ton', basis: 'ton', publication: '  Tedarikçi beyanı ', year: 2025 };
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
    ukEntryId = (await insert(await factorId('ukghg-2026-dogalgaz'), 100, 1)).rows[0].id;
    await db.exec(sql('turkiye_factors_and_units.sql'));
    await db.exec(sql('turkiye_factors_and_units.sql'));
}, 60_000);

describe('veritabanı güncellemesi', () => {
    it('eski kaydın değerini değiştirmez ve ona kaynak uydurmaz', async () => {
        const { rows } = await db.query('select calculated_co2e, factor_publication from emission_entries where id = $1', [oldEntryId]);
        expect(rows[0]).toEqual({ calculated_co2e: 2, factor_publication: null });
    });

    it('Türkiye dışı faktörü kapatır, geçmiş kaydını olduğu gibi bırakır', async () => {
        const { rows } = await db.query('select calculated_co2e, factor_value, factor_region from emission_entries where id = $1', [ukEntryId]);
        expect(rows[0]).toEqual({ calculated_co2e: expect.closeTo(0.204987, 10), factor_value: 2.04987, factor_region: 'UK' });
        const active = await db.query(`select distinct region from emission_factors where is_active`);
        expect(active.rows).toEqual([{ region: 'TR' }]);
        await expect(db.exec(`update emission_factors set is_active = true where region = 'UK'`)).rejects.toThrow();
        const uk = await factorId('ukghg-2026-dogalgaz');
        await expect(as(ALICE, () => insert(uk, 5, 4))).rejects.toThrow(/yeni kayda kapalı/);
    });

    it('değeri olan her aktif faktörün yayını, bağlantısı ve yılı vardır', async () => {
        const { rows } = await db.query<{ n: number }>(`select count(*)::int n from emission_factors
            where is_active and factor_value is not null and (source_publication is null or source_url is null or year is null)`);
        expect(rows[0].n).toBe(0);
        const units = await db.query<{ n: number }>(`select count(*)::int n from emission_factors f where is_active
            and not exists (select 1 from jsonb_array_elements(f.unit_options) o where o->>0 = f.unit)`);
        expect(units.rows[0].n).toBe(0);
    });

    it('önerilen her birimde SQL ve TypeScript aynı sonucu verir ve resmî bağlantıyı korur', async () => {
        const { rows } = await db.query<EmissionFactor>('select * from emission_factors where is_active');
        expect(rows).toHaveLength(37);
        let checked = 0;
        await as(ALICE, async () => {
            for (const source of rows) {
                for (const [unit] of source.unit_options!) {
                    const suggested = suggestFactor(source, unit);
                    if (!suggested) continue;
                    const [saved] = (await insertWith(source.id, 1234.5, 12, { ...suggested, unit, publication: source.source_publication!, year: source.year })).rows;
                    expect(saved.calculated_co2e).toBeCloseTo(calculateCo2(1234.5, { factor_value: suggested.value, factor_basis: suggested.basis }), 8);
                    expect(saved).toMatchObject({ scope_type: source.scope_type, factor_url: source.source_url, factor_region: 'TR', factor_unit: unit });
                    await db.exec('reset role');
                    await db.query('delete from emission_entries where id = $1', [saved.id]);
                    await db.exec('set role authenticated');
                    checked++;
                }
            }
        });
        expect(checked).toBeGreaterThan(30);
    });

    it('kullanıcının faktörüyle hesaplar, ona resmî bağlantı eklemez', async () => {
        const steam = await factorId('tr-buhar');
        const [saved] = (await as(ALICE, () => insertWith(steam, 10, 6, manual))).rows;
        expect(saved).toMatchObject({ calculated_co2e: 6, factor_publication: 'Tedarikçi beyanı', factor_url: null, factor_region: null, scope_type: 'scope2' });

        // Same publication with another value must not keep the official link.
        const gas = await db.query<EmissionFactor>(`select * from emission_factors where code = 'tr-dogalgaz'`);
        const { id, source_publication, year } = gas.rows[0];
        const [edited] = (await as(ALICE, () => insertWith(id, 1000, 6, { value: 2, unit: 'm3', basis: 'kg', publication: source_publication!, year }))).rows;
        expect(edited).toMatchObject({ calculated_co2e: 2, factor_url: null, factor_region: null });
    });

    it('eksik ya da geçersiz faktörü reddeder', async () => {
        const steam = await factorId('tr-buhar');
        const attempt = (change: Partial<Factor>) => as(ALICE, () => insertWith(steam, 10, 7, { ...manual, ...change }));
        await expect(attempt({ value: null })).rejects.toThrow(/faktörü girilmelidir/);
        await expect(attempt({ value: -1 })).rejects.toThrow(/küçük olamaz/);
        await expect(attempt({ publication: '  ' })).rejects.toThrow(/kaynağı yazılmalıdır/);
        await expect(attempt({ year: null })).rejects.toThrow(/yılı geçersiz/);
        await expect(attempt({ unit: 'litre' })).rejects.toThrow(/birim geçersiz/);
        await expect(attempt({ basis: 'gram' })).rejects.toThrow(/tCO2e cinsinden/);
    });

    it('yalnızca faktör değişince de sonucu yeniler', async () => {
        const steam = await factorId('tr-buhar');
        const { rows } = await as(ALICE, () => db.query(
            `update emission_entries set factor_value = 0.5 where factor_id = $1 and period_month = 6 returning calculated_co2e`, [steam]));
        expect(rows).toEqual([{ calculated_co2e: 5 }]);
    });

    it('danışman kendi kaydını günceller, başkası dokunamaz', async () => {
        const gas = await factorId('tr-dogalgaz');
        const id = (await as(ALICE, () => insert(gas, 100, 2))).rows[0].id;
        const update = () => db.query('update emission_entries set quantity = 200 where id = $1 returning calculated_co2e', [id]);
        expect((await as(BOB, update)).rows).toHaveLength(0);
        expect((await as(ALICE, update)).rows[0]).toEqual({ calculated_co2e: expect.closeTo(0.386088, 9) });
        await expect(as(BOB, () => insert(gas, 100, 3))).rejects.toThrow(/row-level security/);
    });

    it('kaynaksız faktörü ve geçersiz miktarı reddeder', async () => {
        const old = (await db.query<{ id: number }>(`select id from emission_factors where source_name = 'Giden Kargolar'`)).rows[0].id;
        await expect(as(ALICE, () => insert(old, 5, 4))).rejects.toThrow(/yeni kayda kapalı/);
        const gas = await factorId('tr-dogalgaz');
        await expect(as(ALICE, () => insert(gas, 0, 4))).rejects.toThrow(/sıfırdan büyük/);
    });

    it('faktör sonradan değişse de kayıt kullanılan değeri saklar', async () => {
        const petrol = await factorId('tr-benzin-arac');
        await as(ALICE, () => insert(petrol, 1000, 5));
        await db.query('update emission_factors set factor_value = 9 where id = $1', [petrol]);
        const { rows } = await db.query('select factor_value, calculated_co2e from emission_entries where factor_id = $1 and period_month = 5', [petrol]);
        expect(rows[0]).toEqual({ factor_value: 2.344, calculated_co2e: expect.closeTo(2.344, 10) });
        await db.query('update emission_factors set factor_value = 2.344 where id = $1', [petrol]);
    });
});
