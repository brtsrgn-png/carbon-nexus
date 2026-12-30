// What each scope contains is fixed by TSRS 2 (Ek A, KGK) and is the only constant here;
// emission factors are entered by the user and never written in the program.
export type Scope = 'scope1' | 'scope2' | 'scope3';

export const SCOPE_STANDARD_URL = 'https://www.kgk.gov.tr/Portalv2Uploads/files/Duyurular/v2/Surdurulebilirlik/RaporlamaStandarti/TSRS%202.pdf';

export const SCOPE_DEFINITIONS: Record<Scope, string> = {
    scope1: 'Bir işletmenin sahip olduğu veya kontrol ettiği kaynaklardan ortaya çıkan doğrudan sera gazı emisyonlarıdır.',
    scope2: 'İşletme tarafından tüketilen satın alınmış veya edinilmiş elektriğin, buharın, ısıtmanın veya soğutmanın üretiminden kaynaklanan dolaylı sera gazı emisyonlarıdır.',
    scope3: 'Kapsam 2 dışında kalan, işletmenin değer zincirinde ortaya çıkan dolaylı sera gazı emisyonlarıdır. 15 kategoriye ayrılır.',
};

export const SCOPE3_CATEGORIES = [
    'Satın alınan mal ve hizmetler',
    'Sermaye malları',
    'Kapsam 1 veya 2\'ye dâhil olmayan yakıt ve enerjiyle ilgili faaliyetler',
    'Yukarı yönlü ulaşım ve dağıtım',
    'Operasyonlarda üretilen atıklar',
    'İş seyahatleri',
    'Çalışanların işe gidiş gelişleri',
    'Yukarı yönlü kiralanan varlıklar',
    'Aşağı yönlü ulaşım ve dağıtım',
    'Satılan ürünlerin işlenmesi',
    'Satılan ürünlerin kullanımı',
    'Satılan ürünlerden kullanım ömrü dolanlara uygulanacak işlem',
    'Aşağı yönlü kiralanan varlıklar',
    'Bayilikler',
    'Yatırımlar',
];
