import {
  ExpenseTemplateItem,
  ExpenseTemplateLang,
  ExpenseTemplateTranslations,
  GarageSettings,
} from '../types/garage';
import { Language, pickLocalized } from './i18nUtils';
import {
  foldDiacritics,
  translateAutomotiveComposite,
} from './automotiveGlossary';

export { foldDiacritics };
export const MAX_EXPENSE_TEMPLATES = 1000;
export const MAX_VISIBLE_QUICK_TEMPLATES = 10;

const VALID_CATEGORY_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const TEMPLATE_TRANSLATION_LANGS: ExpenseTemplateLang[] = ['ru', 'fr', 'en', 'hy', 'ka'];

interface DefaultTemplateSeed {
  id: string;
  category: string;
  labels: Record<ExpenseTemplateLang, string>;
}

const CORE_DEFAULT_EXPENSE_TEMPLATE_SEEDS: DefaultTemplateSeed[] = [
  {
    id: 'tpl_fuel',
    category: 'fuel',
    labels: {
      fr: 'Carburant',
      ru: 'Топливо',
      en: 'Fuel',
      hy: 'Վառելիք',
      ka: 'საწვავი',
    },
  },
  {
    id: 'tpl_transport',
    category: 'transport',
    labels: {
      fr: 'Transport / Dépanneuse',
      ru: 'Доставка / Эвакуатор',
      en: 'Transport / Tow truck',
      hy: 'Տեղափոխում / Էվակուատոր',
      ka: 'ტრანსპორტირება / ევაკუატორი',
    },
  },
  {
    id: 'tpl_oil_change',
    category: 'parts_labor',
    labels: {
      fr: 'Vidange & filtres',
      ru: 'Замена масла и фильтров',
      en: 'Oil & filter change',
      hy: 'Յուղի և ֆիլտրերի փոխարինում',
      ka: 'ზეთისა და ფილტრების შეცვლა',
    },
  },
  {
    id: 'tpl_brake_pads',
    category: 'parts_labor',
    labels: {
      fr: 'Disques & plaquettes de frein',
      ru: 'Тормозные диски и колодки',
      en: 'Brake discs & pads',
      hy: 'Արգելակման սկավառակներ և կոճղակներ',
      ka: 'სამუხრუჭე დისკები და ხუნდები',
    },
  },
  {
    id: 'tpl_timing_belt',
    category: 'parts_labor',
    labels: {
      fr: 'Kit distribution & pompe à eau',
      ru: 'Комплект ГРМ и помпа',
      en: 'Timing belt kit & water pump',
      hy: 'ԳՐՄ հավաքածու և պոմպ',
      ka: 'ძრავის ღვედი (ГРМ) და პომპა',
    },
  },
  {
    id: 'tpl_tires',
    category: 'parts_labor',
    labels: {
      fr: 'Pneus & montage',
      ru: 'Шины и шиномонтаж',
      en: 'Tires & fitting',
      hy: 'Անվադողեր և մոնտաժ',
      ka: 'საბურავები და მონտաჟი',
    },
  },
  {
    id: 'tpl_diagnostics',
    category: 'parts_labor',
    labels: {
      fr: 'Diagnostic & réparation',
      ru: 'Диагностика и ремонт',
      en: 'Diagnostics & repair',
      hy: 'Ախտորոշում և վերանորոգում',
      ka: 'დიაგნოსტიკა და შეკეთება',
    },
  },
  {
    id: 'tpl_ct',
    category: 'controle_technique',
    labels: {
      fr: 'Contrôle Technique (CT)',
      ru: 'Техосмотр (Contrôle Technique)',
      en: 'Technical inspection (MOT)',
      hy: 'Տեխզննում (CT)',
      ka: 'ტექდათვალიერება (CT)',
    },
  },
  {
    id: 'tpl_detailing',
    category: 'detailing',
    labels: {
      fr: 'Lavage & detailing',
      ru: 'Мойка и детейлинг',
      en: 'Wash & detailing',
      hy: 'Լվացում և դեթեյլինգ',
      ka: 'რეცხვა და დეტეილინგი',
    },
  },
  {
    id: 'tpl_admin_docs',
    category: 'admin',
    labels: {
      fr: 'Documents & Carte Grise',
      ru: 'Документы и оформление (Carte Grise)',
      en: 'Documents & Registration',
      hy: 'Փաստաթղթեր և Carte Grise',
      ka: 'დოკუმენტები და Carte Grise',
    },
  },
];

interface GlossaryEntry {
  labels: Record<ExpenseTemplateLang, string>;
  aliases: string[];
}

const AUTOMOTIVE_GLOSSARY: GlossaryEntry[] = [
  {
    labels: { fr: 'Pneu', ru: 'Покрышка', en: 'Tire', hy: 'Անվադող', ka: 'საბურավი' },
    aliases: ['покрышка', 'покрышку', 'покрышки', 'покрышек', 'шина', 'резина', 'pneu', 'tire', 'tyre', 'անվադող', 'საბურավი'],
  },
  {
    labels: { fr: 'Pneus', ru: 'Шины', en: 'Tires', hy: 'Անվադողեր', ka: 'საბურավები' },
    aliases: ['шины', 'pneus', 'tires', 'tyres', 'անվադողեր', 'საბურավები'],
  },
  {
    labels: { fr: 'Jante', ru: 'Диск колесный', en: 'Wheel rim', hy: 'Անվահեծ', ka: 'დისკი' },
    aliases: ['литой диск', 'колесный диск', 'jante', 'jantes', 'rim', 'wheel rim', 'անվահեծ'],
  },
  {
    labels: { fr: 'Équilibrage des roues', ru: 'Балансировка колёс', en: 'Wheel balancing', hy: 'Անիվների բալանսավորում', ka: 'ბორბლების ბალანსირება' },
    aliases: ['балансировка', 'балансировка колес', 'equilibrage', 'wheel balancing'],
  },
  {
    labels: { fr: 'Géométrie / Parallélisme', ru: 'Развал-схождение', en: 'Wheel alignment', hy: 'Անիվների բացվածք', ka: 'თვლების შეყრა-განშლა' },
    aliases: ['развал-схождение', 'развал схождение', 'сход-развал', 'geometrie', 'parallelisme', 'wheel alignment'],
  },
  {
    labels: { fr: 'Carburant', ru: 'Топливо', en: 'Fuel', hy: 'Վառելիք', ka: 'საწვავი' },
    aliases: ['топливо', 'заправка', 'дозаправка', 'бензин', 'солярка', 'carburant', 'essence', 'gazole', 'fuel', 'վառելիք', 'საწვავი'],
  },
  {
    labels: { fr: 'Dépanneuse / Remorquage', ru: 'Эвакуатор', en: 'Tow truck', hy: 'Էվակուատոր', ka: 'ევაკუატორი' },
    aliases: ['эвакуатор', 'эвакуация', 'depanneuse', 'remorquage', 'tow truck', 'towing', 'էվակուատոր', 'ევაკუატორი'],
  },
  {
    labels: { fr: 'Transport / Convoyage', ru: 'Доставка / Перегон', en: 'Transport / Delivery', hy: 'Տեղափոխում', ka: 'ტრანსპორტირება' },
    aliases: ['доставка', 'перегон', 'автовоз', 'transport', 'convoyage', 'livraison', 'delivery', 'տեղափոխում', 'ტრანსპორტირება'],
  },
  {
    labels: { fr: 'Vidange', ru: 'Замена масла', en: 'Oil change', hy: 'Յուղի փոխարինում', ka: 'ზეთის შეცვლა' },
    aliases: ['замена масла', 'масло двигателя', 'vidange', 'oil change', 'յուղի փոխարինում', 'ზეთის შეცვლა'],
  },
  {
    labels: { fr: 'Huile moteur', ru: 'Моторное масло', en: 'Engine oil', hy: 'Շարժիչի յուղ', ka: 'ძრავის ზეთი' },
    aliases: ['масло', 'моторное масло', 'huile', 'huile moteur', 'engine oil', 'oil'],
  },
  {
    labels: { fr: 'Filtre', ru: 'Фильтр', en: 'Filter', hy: 'Ֆիլտր', ka: 'ფილტრი' },
    aliases: ['фильтр', 'фильтры', 'filtre', 'filtres', 'filter', 'filters', 'ֆիլտր', 'ფილტრი'],
  },
  {
    labels: { fr: 'Filtre à huile', ru: 'Масляный фильтр', en: 'Oil filter', hy: 'Յուղի ֆիլտր', ka: 'ზეთის ფილტრი' },
    aliases: ['масляный фильтр', 'filtre a huile', 'oil filter'],
  },
  {
    labels: { fr: 'Filtre à air', ru: 'Воздушный фильтр', en: 'Air filter', hy: 'Օդի ֆիլտր', ka: 'ჰაერის ფილტრი' },
    aliases: ['воздушный фильтр', 'filtre a air', 'air filter'],
  },
  {
    labels: { fr: 'Filtre d’habitacle', ru: 'Салонный фильтр', en: 'Cabin filter', hy: 'Սրահի ֆիլտր', ka: 'სალონის ფილტრი' },
    aliases: ['салонный фильтр', 'filtre habitacle', 'filtre dhabitacle', 'cabin filter'],
  },
  {
    labels: { fr: 'Plaquettes de frein', ru: 'Тормозные колодки', en: 'Brake pads', hy: 'Արգելակման կոճղակներ', ka: 'სამუხრუჭე ხუნდები' },
    aliases: ['тормозные колодки', 'колодки', 'plaquettes de frein', 'plaquettes', 'brake pads'],
  },
  {
    labels: { fr: 'Disques de frein', ru: 'Тормозные диски', en: 'Brake discs', hy: 'Արգելակման սկավառակներ', ka: 'სამუხრუჭე დისკები' },
    aliases: ['тормозные диски', 'disques de frein', 'brake discs', 'brake rotors'],
  },
  {
    labels: { fr: 'Batterie', ru: 'Аккумулятор', en: 'Battery', hy: 'Մարտկոց', ka: 'აკუმულატორი' },
    aliases: ['аккумулятор', 'акб', 'батарея', 'batterie', 'battery', 'մարտկոց', 'აკუმულატორი'],
  },
  {
    labels: { fr: 'Bougies d’allumage', ru: 'Свечи зажигания', en: 'Spark plugs', hy: 'Այրման մոմեր', ka: 'აალების სანთლები' },
    aliases: ['свечи зажигания', 'свечи', 'свеча', 'bougies', 'bougie', 'spark plugs', 'spark plug'],
  },
  {
    labels: { fr: 'Kit de distribution', ru: 'Комплект ГРМ', en: 'Timing belt kit', hy: 'ԳՐՄ հավաքածու', ka: 'ძრავის ღვედის კომპლექტი' },
    aliases: ['грм', 'ремень грм', 'цепь грм', 'комплект грм', 'kit distribution', 'courroie distribution', 'timing belt', 'timing chain'],
  },
  {
    labels: { fr: 'Embrayage', ru: 'Сцепление', en: 'Clutch', hy: 'Սեղմակ', ka: 'გადაბმულობა' },
    aliases: ['сцепление', 'комплект сцепления', 'embrayage', 'kit embrayage', 'clutch'],
  },
  {
    labels: { fr: 'Amortisseur', ru: 'Амортизатор', en: 'Shock absorber', hy: 'Մեղմիչ', ka: 'ამორტიზატორი' },
    aliases: ['амортизатор', 'амортизаторы', 'стойка', 'amortisseur', 'amortisseurs', 'shock absorber'],
  },
  {
    labels: { fr: 'Suspension', ru: 'Подвеска', en: 'Suspension', hy: 'Կախոց', ka: 'სავალი ნაწილი' },
    aliases: ['подвеска', 'ходовая', 'suspension', 'կախոց', 'სავალი ნაწილი'],
  },
  {
    labels: { fr: 'Démarreur', ru: 'Стартер', en: 'Starter motor', hy: 'Ստարտեր', ka: 'სტარტერი' },
    aliases: ['стартер', 'demarreur', 'starter', 'starter motor'],
  },
  {
    labels: { fr: 'Alternateur', ru: 'Генератор', en: 'Alternator', hy: 'Գեներատոր', ka: 'გენერატორი' },
    aliases: ['генератор', 'alternateur', 'alternator'],
  },
  {
    labels: { fr: 'Radiateur', ru: 'Радиатор', en: 'Radiator', hy: 'Ռադիատոր', ka: 'რადიატორი' },
    aliases: ['радиатор', 'radiateur', 'radiator'],
  },
  {
    labels: { fr: 'Climatisation', ru: 'Кондиционер', en: 'Air conditioning', hy: 'Օդորակիչ', ka: 'კონდიციონერი' },
    aliases: ['кондиционер', 'заправка кондиционера', 'климат', 'climatisation', 'clim', 'air conditioning', 'ac recharge'],
  },
  {
    labels: { fr: 'Pare-brise', ru: 'Лобовое стекло', en: 'Windshield', hy: 'Դիմապակի', ka: 'საქარე მინა' },
    aliases: ['лобовое стекло', 'лобовое', 'pare-brise', 'pare brise', 'windshield', 'windscreen'],
  },
  {
    labels: { fr: 'Vitre / Glace', ru: 'Стекло', en: 'Window glass', hy: 'Ապակի', ka: 'მინა' },
    aliases: ['стекло', 'vitre', 'glass', 'window'],
  },
  {
    labels: { fr: 'Phare / Optique', ru: 'Фара', en: 'Headlight', hy: 'Լուսարձակ', ka: 'ფარი' },
    aliases: ['фара', 'фары', 'оптика', 'phare', 'phares', 'optique', 'headlight', 'headlights'],
  },
  {
    labels: { fr: 'Polissage des phares', ru: 'Полировка фар', en: 'Headlight polishing', hy: 'Լուսարձակների փայլեցում', ka: 'ფარების პოლირება' },
    aliases: ['полировка фар', 'renovation phares', 'lustrage phares', 'headlight polishing', 'headlight restoration'],
  },
  {
    labels: { fr: 'Pare-chocs', ru: 'Бампер', en: 'Bumper', hy: 'Բամպեր', ka: 'ბამპერი' },
    aliases: ['бампер', 'передний бампер', 'задний бампер', 'pare-chocs', 'pare chocs', 'bumper'],
  },
  {
    labels: { fr: 'Rétroviseur', ru: 'Зеркало', en: 'Side mirror', hy: 'Հայելի', ka: 'სარკე' },
    aliases: ['зеркало', 'боковое зеркало', 'retroviseur', 'mirror', 'side mirror'],
  },
  {
    labels: { fr: 'Essuie-glaces', ru: 'Дворники', en: 'Wiper blades', hy: 'Ապակեմաքրիչներ', ka: 'საწმენდები' },
    aliases: ['дворники', 'щетки стеклоочистителя', 'essuie-glace', 'essuie-glaces', 'wiper blades', 'wipers'],
  },
  {
    labels: { fr: 'Liquide de refroidissement', ru: 'Антифриз / Охлаждающая жидкость', en: 'Coolant', hy: 'Հովացման հեղուկ', ka: 'ანტიფრიზი' },
    aliases: ['антифриз', 'охлаждающая жидкость', 'тосол', 'liquide de refroidissement', 'coolant', 'antifreeze'],
  },
  {
    labels: { fr: 'Liquide de frein', ru: 'Тормозная жидкость', en: 'Brake fluid', hy: 'Արգելակման հեղուկ', ka: 'სამუხრუჭე სითხე' },
    aliases: ['тормозная жидкость', 'liquide de frein', 'brake fluid'],
  },
  {
    labels: { fr: 'Lavage & nettoyage', ru: 'Мойка', en: 'Car wash', hy: 'Լվացում', ka: 'რეცხვა' },
    aliases: ['мойка', 'автомойка', 'lavage', 'nettoyage', 'car wash', 'wash', 'լվացում', 'რეცხვა'],
  },
  {
    labels: { fr: 'Nettoyage intérieur / Pressing', ru: 'Химчистка салона', en: 'Interior detailing', hy: 'Սրահի քիմմաքրում', ka: 'სალონის ქიმწმენდა' },
    aliases: ['химчистка', 'химчистка салона', 'pressing', 'nettoyage interieur', 'interior detailing'],
  },
  {
    labels: { fr: 'Polissage / Lustrage', ru: 'Полировка', en: 'Polishing', hy: 'Փայլեցում', ka: 'პოლირება' },
    aliases: ['полировка', 'полная полировка', 'lustrage', 'polissage', 'polishing'],
  },
  {
    labels: { fr: 'Carrosserie & Peinture', ru: 'Кузовные работы и покраска', en: 'Bodywork & Paint', hy: 'Թափքի աշխատանք և ներկում', ka: 'ძარის სამუშაოები და შეღებვა' },
    aliases: ['покраска', 'кузов', 'кузовной ремонт', 'carrosserie', 'peinture', 'bodywork', 'paint'],
  },
  {
    labels: { fr: 'Contrôle technique', ru: 'Техосмотр', en: 'Technical inspection', hy: 'Տեխզննում', ka: 'ტექდათვალიერება' },
    aliases: ['техосмотр', 'диагностическая карта', 'controle technique', 'ct', 'technical inspection', 'mot'],
  },
  {
    labels: { fr: 'Diagnostic électronique', ru: 'Компьютерная диагностика', en: 'Electronic diagnostics', hy: 'Համակարգչային ախտորոշում', ka: 'კომპიუტერული დიაგნოსტიკა' },
    aliases: ['диагностика', 'компьютерная диагностика', 'diagnostic', 'diagnostique', 'diagnostics', 'obd'],
  },
  {
    labels: { fr: 'Assurance', ru: 'Страховка', en: 'Insurance', hy: 'Ապահովագրություն', ka: 'დაზღვევა' },
    aliases: ['страховка', 'осаго', 'каско', 'assurance', 'insurance'],
  },
  {
    labels: { fr: 'Carte grise / Immatriculation', ru: 'Оформление / Документы', en: 'Registration / Title', hy: 'Փաստաթղթերի ձևակերպում', ka: 'დოკუმენტების გაფორმება' },
    aliases: ['документы', 'оформление', 'постановка на учет', 'госпошлина', 'carte grise', 'immatriculation', 'registration'],
  },
  {
    labels: { fr: 'Double de clé', ru: 'Дубликат ключа', en: 'Spare key', hy: 'Բանալու կրկնօրինակ', ka: 'გასაღების დუბლიკატი' },
    aliases: ['ключ', 'дубликат ключа', 'двойной ключ', 'cle', 'double de cle', 'spare key', 'key'],
  },
  {
    labels: { fr: 'Échappement / Catalyseur', ru: 'Глушитель / Катализатор', en: 'Exhaust / Catalytic converter', hy: 'Խլացուցիչ / Կատալիզատոր', ka: 'მაყუჩი / კატალიზატორი' },
    aliases: ['глушитель', 'выхлоп', 'катализатор', 'сажевый фильтр', 'echappement', 'catalyseur', 'fap', 'exhaust', 'catalytic'],
  },
  {
    labels: { fr: 'Turbo', ru: 'Турбина', en: 'Turbocharger', hy: 'Տուրբին', ka: 'ტურბინა' },
    aliases: ['турбина', 'турбо', 'turbo', 'turbocompresseur', 'turbocharger'],
  },
  {
    labels: { fr: 'Injecteur', ru: 'Форсунка', en: 'Fuel injector', hy: 'Ներարկիչ', ka: 'ინჟექტორი' },
    aliases: ['форсунка', 'форсунки', 'injecteur', 'injecteurs', 'injector'],
  },
  {
    labels: { fr: 'Roulement de roue', ru: 'Ступичный подшипник', en: 'Wheel bearing', hy: 'Անվի առանցքակալ', ka: 'ბორბლის საკისარი' },
    aliases: ['подшипник', 'ступичный подшипник', 'ступица', 'roulement', 'wheel bearing'],
  },
  {
    labels: { fr: 'Boîte de vitesses', ru: 'Коробка передач', en: 'Gearbox', hy: 'Փոխանցման տուփ', ka: 'გადაცემათა კოლოფი' },
    aliases: ['коробка передач', 'акпп', 'мкпп', 'кпп', 'boite de vitesses', 'boite auto', 'gearbox', 'transmission'],
  },
  {
    labels: { fr: 'Moteur', ru: 'Двигатель', en: 'Engine', hy: 'Շարժիչ', ka: 'ძრავი' },
    aliases: ['двигатель', 'мотор', 'moteur', 'engine'],
  },
  {
    labels: { fr: 'Parking / Gardiennage', ru: 'Парковка / Стоянка', en: 'Parking / Storage', hy: 'Կայանատեղի', ka: 'პარკინგი' },
    aliases: ['парковка', 'стоянка', 'parking', 'stationnement', 'gardiennage'],
  },
  {
    labels: { fr: 'Remplacement', ru: 'Замена', en: 'Replacement', hy: 'Փոխարինում', ka: 'შეცვლა' },
    aliases: ['замена', 'поменять', 'remplacement', 'changement', 'replacement', 'change'],
  },
  {
    labels: { fr: 'Réparation', ru: 'Ремонт', en: 'Repair', hy: 'Վերանորոգում', ka: 'შეკეთება' },
    aliases: ['ремонт', 'починка', 'reparation', 'repair', 'fix'],
  },
  {
    labels: { fr: 'Entretien', ru: 'Обслуживание', en: 'Maintenance', hy: 'Սպասարկում', ka: 'მომსახურება' },
    aliases: ['обслуживание', 'то', 'сервис', 'entretien', 'maintenance', 'service'],
  },
  {
    labels: { fr: 'Contrôle / Vérification', ru: 'Проверка', en: 'Inspection / Check', hy: 'Ստուգում', ka: 'შემოწმება' },
    aliases: ['проверка', 'осмотр', 'controle', 'verification', 'check', 'inspection'],
  },
  {
    labels: { fr: 'Montage', ru: 'Установка / Монтаж', en: 'Installation / Fitting', hy: 'Տեղադրում', ka: 'მონტաჟი' },
    aliases: ['установка', 'монтаж', 'шиномонтаж', 'montage', 'pose', 'installation', 'fitting'],
  },
  {
    labels: { fr: 'Recharge', ru: 'Зарядка / Заправка', en: 'Recharge', hy: 'Լիցքավորում', ka: 'დატენვა / შევსება' },
    aliases: ['зарядка', 'доливка', 'recharge', 'appoint'],
  },
];

const LATIN_TO_CYR_MULTI: [string, string][] = [
  ['shch', 'щ'],
  ['sch', 'щ'],
  ['zh', 'ж'],
  ['ch', 'ч'],
  ['sh', 'ш'],
  ['kh', 'х'],
  ['ts', 'ц'],
  ['tc', 'ц'],
  ['yu', 'ю'],
  ['ju', 'ю'],
  ['ya', 'я'],
  ['ja', 'я'],
  ['yo', 'ё'],
  ['jo', 'ё'],
  ['ye', 'е'],
  ['je', 'е'],
];

const LATIN_TO_CYR_SINGLE: Record<string, string> = {
  a: 'а',
  b: 'б',
  c: 'ц',
  d: 'д',
  e: 'е',
  f: 'ф',
  g: 'г',
  h: 'х',
  i: 'и',
  j: 'й',
  k: 'к',
  l: 'л',
  m: 'м',
  n: 'н',
  o: 'о',
  p: 'п',
  q: 'к',
  r: 'р',
  s: 'с',
  t: 'т',
  u: 'у',
  v: 'в',
  w: 'в',
  x: 'кс',
  y: 'ы',
  z: 'з',
};

const CYR_TO_LATIN_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

export function latinToCyrillic(input: string): string {
  const src = foldDiacritics(input);
  let out = '';
  let i = 0;
  while (i < src.length) {
    let matched = false;
    for (const [lat, cyr] of LATIN_TO_CYR_MULTI) {
      if (src.startsWith(lat, i)) {
        out += cyr;
        i += lat.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    const ch = src[i];
    out += LATIN_TO_CYR_SINGLE[ch] ?? ch;
    i += 1;
  }
  return out;
}

export function cyrillicToLatin(input: string): string {
  const lower = foldDiacritics(input);
  let out = '';
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    out += CYR_TO_LATIN_MAP[ch] ?? ch;
  }
  return out;
}

function normalizePhoneticLatin(input: string): string {
  return cyrillicToLatin(input)
    .replace(/w/g, 'v')
    .replace(/qu|q/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/kh/g, 'h')
    .replace(/y/g, 'i')
    .replace(/j/g, 'i')
    .replace(/yo/g, 'e')
    .replace(/ё/g, 'e')
    .replace(/э/g, 'e')
    .replace(/c(?=[ei])/g, 's')
    .replace(/c/g, 'k')
    .replace(/[^a-z0-9\u0400-\u04ff\u0530-\u058f\u10a0-\u10ff\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectTemplateInputLanguage(
  rawText: string,
  uiLang: Language = 'fr'
): ExpenseTemplateLang {
  const text = String(rawText || '').trim();
  if (/[\u0530-\u058F]/.test(text)) return 'hy';
  if (/[\u10A0-\u10FF]/.test(text)) return 'ka';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru';

  const folded = foldDiacritics(text);
  const hasFrenchAccents = /[éèêëàâäçîïôöùûüÿœæ]/i.test(text);
  const frenchHints =
    /\b(de|du|des|et|la|le|les|un|une|pour|avec|pneu|pneus|vidange|frein|freins|carburant|depanneuse|controle|lavage|remplacement|reparation|courroie|pare|carte|grise|batterie|filtre|filtres|climatisation|embrayage|bougie|bougies|huile|boite|vitesse|vitesses|capteur|bloc|pompe|tuyau|durite|support|cylindre|tambour|moyeu|rotule|cardan|culasse|soupape|injecteur|calculateur|amortisseur|compresseur|condenseur|alternateur|demarreur|radiateur|thermostat|ventilateur|essuie|retroviseur|plaquette|plaquettes|disque|disques|machoires|maitre|reservoir|liquide|refroidissement|direction|assistee|hydraulique|moteur|roue|roues|piston|contacteur|feux|mastervac|repartiteur|flexible|habitacle|carburant|automatique|gasoil|essence|etrier|echappement|silencieux|collecteur|bobine|carter|joint|soufflet|biellette|silentbloc|triangle|cremaillere|volant|vitre|serrure|poignee|ceinture|fusible|relais|ampoule|jante)\b/;
  if (hasFrenchAccents || frenchHints.test(folded)) return 'fr';

  const englishHints =
    /\b(tire|tires|tyre|fuel|oil|brake|pads|discs|wash|tow|truck|replacement|repair|diagnostics|battery|filter|windshield|headlight|insurance|parking|clutch|spark|coolant|fluid|sensor|hose|caliper|bearing)\b/;
  if (englishHints.test(folded)) return 'en';

  if (uiLang === 'fr') return 'fr';
  return 'fr';
}

export function autoTranslateTemplateLabel(
  rawLabel: string,
  uiLang: Language = 'fr'
): {
  sourceLang: ExpenseTemplateLang;
  labels: Record<ExpenseTemplateLang, string>;
} {
  const clean = String(rawLabel || '').trim().slice(0, 140);
  const sourceLang = detectTemplateInputLanguage(clean, uiLang);
  const labels: Record<ExpenseTemplateLang, string> = {
    fr: clean,
    ru: clean,
    en: clean,
    hy: clean,
    ka: clean,
  };

  if (!clean) return { sourceLang, labels };

  for (const target of TEMPLATE_TRANSLATION_LANGS) {
    if (target === sourceLang) {
      labels[target] = clean;
    } else {
      labels[target] =
        translateAutomotiveComposite(clean, sourceLang, target).slice(0, 140) || clean;
    }
  }

  return { sourceLang, labels };
}

const BUILTIN_CATALOG_EXPENSE_ENTRIES: readonly [string, string][] = [
  ['Filtre à huile', 'parts_labor'],
  ['Plaquette de frein', 'parts_labor'],
  ['Disque de frein', 'parts_labor'],
  ['Protection de disque de frein', 'parts_labor'],
  ['Tambour de frein', 'parts_labor'],
  ['Étrier de frein', 'parts_labor'],
  ["Support d'étrier de frein", 'parts_labor'],
  ["Piston d'étrier de frein", 'parts_labor'],
  ['Câble de frein à main', 'parts_labor'],
  ['Mâchoires de frein à main', 'parts_labor'],
  ['Cylindre de roue', 'parts_labor'],
  ['Flexible de frein', 'parts_labor'],
  ['Tuyau de frein', 'parts_labor'],
  ['Durite de dépression', 'parts_labor'],
  ['Maître-cylindre', 'parts_labor'],
  ['Réservoir de liquide de frein', 'parts_labor'],
  ['Capteur ABS', 'parts_labor'],
  ['Bloc ABS', 'parts_labor'],
  ['Contacteur de feux stop', 'parts_labor'],
  ['Pompe à vide de frein', 'parts_labor'],
  ['Mastervac', 'parts_labor'],
  ['Répartiteur de frein', 'parts_labor'],
  ['Filtre à air', 'parts_labor'],
  ["Filtre d'habitacle", 'parts_labor'],
  ['Filtre à carburant', 'parts_labor'],
  ['Filtre boite automatique', 'parts_labor'],
  ['Huile moteur', 'fluids'],
  ['Huile pour boîte de vitesse automatique', 'fluids'],
  ['Huile boîte de vitesse', 'fluids'],
  ['Huile direction assistée', 'fluids'],
  ['Huile hydraulique', 'fluids'],
  ['Liquide de refroidissement', 'fluids'],
  ['Eau distillée', 'fluids'],
  ['Liquide de frein', 'fluids'],
  ['Lave-glace', 'fluids'],
  ['Liquide d’échappement diesel', 'fluids'],
  ['Essuie-glace', 'parts_labor'],
  ['Essuie-glace arrière', 'parts_labor'],
  ["Bras d'essuie-glace", 'parts_labor'],
  ["Lame d'essuie-glace", 'parts_labor'],
  ["Moteur d'essuie-glace", 'parts_labor'],
  ["Tringlerie d'essuie-glace", 'parts_labor'],
  ['Pompe de lave-glace', 'parts_labor'],
  ['Réservoir lave-glace', 'parts_labor'],
  ['Gicleur de lave-glace', 'parts_labor'],
  ['Gicleur de lave-phare', 'parts_labor'],
  ['Pompe lave phare', 'parts_labor'],
  ['Bouchon de vidange', 'parts_labor'],
  ['Joint de bouchon vidange', 'parts_labor'],
  ["Jauge d'huile", 'parts_labor'],
  ["Carter d'huile", 'parts_labor'],
  ["Joint de carter d'huile", 'parts_labor'],
  ['Pompe à huile', 'parts_labor'],
  ["Capteur de pression d'huile", 'parts_labor'],
  ["Refroidisseur d'huile", 'parts_labor'],
  ["Joint de refroidisseur d'huile", 'parts_labor'],
  ['Tuyau de graissage turbo', 'parts_labor'],
  ["Sonde de temperature d'huile", 'parts_labor'],
  ['Joint de pompe à huile', 'parts_labor'],
  ["Reniflard d'huile", 'parts_labor'],
  ['Joint de reniflard', 'parts_labor'],
  ["Tuyau d'huile", 'parts_labor'],
  ['Courroie de distribution', 'parts_labor'],
  ['Galet tendeur de courroie de distribution', 'parts_labor'],
  ['Tendeur de courroie de distribution', 'parts_labor'],
  ['Chaîne de distribution', 'parts_labor'],
  ['Tendeur de chaine de distribution', 'parts_labor'],
  ['Guide fixe de chaîne de distribution', 'parts_labor'],
  ['Joint de carter de distribution', 'parts_labor'],
  ["Courroie d'alternateur", 'parts_labor'],
  ["Poulie tendeur de courroie d'accessoire", 'parts_labor'],
  ['Courroie trapézoïdale', 'parts_labor'],
  ["Galet tendeur de courroie d'accessoire", 'parts_labor'],
  ['Poulie damper', 'parts_labor'],
  ["Poulie d'alternateur", 'parts_labor'],
  ['Vis de poulie de vilebrequin', 'parts_labor'],
  ['Joint de cache-culbuteurs', 'parts_labor'],
  ['Joint de culasse', 'parts_labor'],
  ['Vis de culasse', 'parts_labor'],
  ["Bouchon d'huile moteur", 'parts_labor'],
  ['Poussoir hydraulique', 'parts_labor'],
  ['Joint de queue de soupape', 'parts_labor'],
  ["Soupape d'échappement", 'parts_labor'],
  ['Arbre à came', 'parts_labor'],
  ["Soupape d'admission", 'parts_labor'],
  ['Culbuteur', 'parts_labor'],
  ["Joint d'arbre", 'parts_labor'],
  ['Culasse', 'parts_labor'],
  ['Cache-culbuteur', 'parts_labor'],
  ['Vanne EGR', 'parts_labor'],
  ['Joint de vanne egr', 'parts_labor'],
  ['Refroidisseur EGR', 'parts_labor'],
  ['Support moteur', 'parts_labor'],
  ['Joint spi de vilebrequin', 'parts_labor'],
  ['Segment de piston', 'parts_labor'],
  ['Coussinet de bielle', 'parts_labor'],
  ['Coussinet de vilebrequin', 'parts_labor'],
  ['Carter de protection sous moteur', 'parts_labor'],
  ['Vis de volant moteur', 'parts_labor'],
  ["Joint collecteur d'admission", 'parts_labor'],
  ["Joints de collecteur d'échappement", 'parts_labor'],
  ["Collecteur d'admission", 'parts_labor'],
  ["Collecteur d'échappement", 'parts_labor'],
  ['Radiateur', 'parts_labor'],
  ['Ventilateur moteur', 'parts_labor'],
  ['Thermostat', 'parts_labor'],
  ['Pompe à eau', 'parts_labor'],
  ["Vase d'expansion", 'parts_labor'],
  ['Durite de refroidissement', 'parts_labor'],
  ['Sonde de température de liquide de refroidissement', 'parts_labor'],
  ['Bouchon liquide de refroidissement', 'parts_labor'],
  ['Joint de liquide de refroidissement', 'parts_labor'],
  ['Bride de liquide de refroidissement', 'parts_labor'],
  ['Joint de calorstat', 'parts_labor'],
  ['Bouchon de radiateur', 'parts_labor'],
  ['Joint pompe à eau', 'parts_labor'],
  ['Pompe à eau additionnelle', 'parts_labor'],
  ['Faisceau moteur', 'parts_labor'],
  ["Module d'allumage", 'parts_labor'],
  ["Bougies d'allumage", 'parts_labor'],
  ['Bougie de préchauffage', 'parts_labor'],
  ["Bobine d'allumage", 'parts_labor'],
  ["Faisceau d'allumage", 'parts_labor'],
  ['Boîtier de préchauffage', 'parts_labor'],
  ['Capteur PMH', 'parts_labor'],
  ["Capteur d'arbre à cames", 'parts_labor'],
  ['Capteur de cliquetis', 'parts_labor'],
  ['Turbo', 'parts_labor'],
  ['Durite de turbo', 'parts_labor'],
  ['Intercooler', 'parts_labor'],
  ['Joint de turbo', 'parts_labor'],
  ['Électrovanne de turbo', 'parts_labor'],
  ["Débitmètre d'air", 'parts_labor'],
  ['Boîtier papillon', 'parts_labor'],
  ["Capteur de pression d'admission", 'parts_labor'],
  ['Capteur de pression de suralimentation', 'parts_labor'],
  ["Capteur température d'air admission", 'parts_labor'],
  ["Câble d'accélérateur", 'parts_labor'],
  ["Capteur de position de pédale d'accélérateur", 'parts_labor'],
  ["Durite d'admission d'air", 'parts_labor'],
  ['Injecteur', 'parts_labor'],
  ["Rampe d'injection", 'parts_labor'],
  ['Joint injecteur', 'parts_labor'],
  ['Pompe à injection', 'parts_labor'],
  ['Régulateur de pression du carburant', 'parts_labor'],
  ['Capteur pression de carburant', 'parts_labor'],
  ['Tuyau de carburant', 'parts_labor'],
  ['Pompe à carburant dans le réservoir', 'parts_labor'],
  ['Bouchon de réservoir de carburant', 'parts_labor'],
  ['Sonde lambda', 'parts_labor'],
  ['Sonde lambda (NOx)', 'parts_labor'],
  ["Tuyau d'échappement", 'parts_labor'],
  ["Joint d'étanchéité tuyau d'échappement", 'parts_labor'],
  ['Catalyseur', 'parts_labor'],
  ['Filtre à particules (FAP)', 'parts_labor'],
  ["Capteur de pression des gaz d'échappement", 'parts_labor'],
  ["Capteur de température des gaz d'échappement", 'parts_labor'],
  ['Silencieux intermédiaire', 'parts_labor'],
  ["Pot d'échappement", 'parts_labor'],
  ["Tresse d'échappement", 'parts_labor'],
  ["Collier de serrage d'échappement", 'parts_labor'],
  ["Silent-bloc d'échappement", 'parts_labor'],
  ['Écrou de roue', 'parts_labor'],
  ['Roulement de roue', 'parts_labor'],
  ['Moyeu de roue', 'parts_labor'],
  ['Bras de suspension', 'parts_labor'],
  ['Silent bloc de triangle', 'parts_labor'],
  ['Rotule de suspension', 'parts_labor'],
  ['Barre stabilisatrice', 'parts_labor'],
  ['Biellette de barre stabilisatrice', 'parts_labor'],
  ['Silent bloc de barre stabilisatrice', 'parts_labor'],
  ['Rotule axiale', 'parts_labor'],
  ['Soufflet de direction', 'parts_labor'],
  ['Barre de direction', 'parts_labor'],
  ['Crémaillère de direction', 'parts_labor'],
  ['Pompe de direction assistée', 'parts_labor'],
  ['Colonne de direction', 'parts_labor'],
  ['Rotule de direction', 'parts_labor'],
  ['Biellette de direction', 'parts_labor'],
  ['Antivols de roue', 'parts_labor'],
  ['Élargisseur de voie', 'parts_labor'],
  ['Support de boite de vitesse', 'parts_labor'],
  ["Silent bloc d'essieu", 'parts_labor'],
  ['Amortisseur', 'parts_labor'],
  ["Ressort d'amortisseur", 'parts_labor'],
  ['Support amortisseur', 'parts_labor'],
  ["Butée d'amortisseur", 'parts_labor'],
  ['Réservoir de liquide de direction assistée', 'parts_labor'],
  ['Cardan', 'parts_labor'],
  ['Soufflet de cardan', 'parts_labor'],
  ['Joint homocinétique', 'parts_labor'],
  ['Ampoule pour feu de croisement', 'parts_labor'],
  ['Ampoule feu de route', 'parts_labor'],
  ['Ampoule antibrouillard', 'parts_labor'],
  ['Ampoule de clignotant', 'parts_labor'],
  ['Ampoule de feu arrière', 'parts_labor'],
  ['Ampoule feu éclaireur de plaque', 'parts_labor'],
  ['Ampoule de feu stop', 'parts_labor'],
  ['Phare avant', 'parts_labor'],
  ['Phare avant LED', 'parts_labor'],
  ['Feux arrière LED', 'parts_labor'],
  ['Phare xénon', 'parts_labor'],
  ['Feu arrière', 'parts_labor'],
  ['Feu antibrouillard', 'parts_labor'],
  ['Clignotant', 'parts_labor'],
  ["Éclairage de plaque d'immatriculation", 'parts_labor'],
  ['Contacteur de feu de recul', 'parts_labor'],
  ['Commodo de phare', 'parts_labor'],
  ['3e feu de stop', 'parts_labor'],
  ['Éclairage intérieur', 'parts_labor'],
  ['Bouton warning', 'parts_labor'],
  ['Feu diurne', 'parts_labor'],
  ['Batterie', 'parts_labor'],
  ['Alternateur', 'parts_labor'],
  ['Démarreur', 'parts_labor'],
  ['Klaxon', 'parts_labor'],
  ['Calculateur moteur', 'parts_labor'],
  ['Contacteur tournant', 'parts_labor'],
  ['Bouton de lève-vitre', 'parts_labor'],
  ['Moteur de lève-vitre', 'parts_labor'],
  ['Radar de recul', 'parts_labor'],
  ['Caméra de recul', 'parts_labor'],
  ['Capteur de pression pneu (TPMS)', 'parts_labor'],
  ['Fermeture centralisée', 'parts_labor'],
  ['Compresseur de climatisation', 'parts_labor'],
  ['Pressostat de clim', 'parts_labor'],
  ['Sonde de température extérieure', 'parts_labor'],
  ['Sonde de température habitacle', 'parts_labor'],
  ['Capteur de vitesse', 'parts_labor'],
  ['Fusible', 'parts_labor'],
  ['Relais multifonction', 'parts_labor'],
  ['Condenseur de clim', 'parts_labor'],
  ['Évaporateur de clim', 'parts_labor'],
  ['Détendeur de climatisation', 'parts_labor'],
  ['Bouteille déshydratante', 'parts_labor'],
  ["Pulseur d'air", 'parts_labor'],
  ['Radiateur de chauffage', 'parts_labor'],
  ['Résistance de chauffage', 'parts_labor'],
  ['Tuyau de clim', 'parts_labor'],
  ["Kit d'embrayage", 'parts_labor'],
  ["Disque d'embrayage", 'parts_labor'],
  ["Mécanisme d'embrayage", 'parts_labor'],
  ["Butée d'embrayage", 'parts_labor'],
  ["Butée d'embrayage hydraulique", 'parts_labor'],
  ["Émetteur d'embrayage", 'parts_labor'],
  ["Récepteur d'embrayage", 'parts_labor'],
  ["Câble d'embrayage", 'parts_labor'],
  ["Capteur d'embrayage", 'parts_labor'],
  ['Volant moteur', 'parts_labor'],
  ['Tringlerie de boîte de vitesse', 'parts_labor'],
  ['Joint spi de boîte de vitesse manuel', 'parts_labor'],
  ['Rétroviseur', 'parts_labor'],
  ['Miroir de rétroviseur', 'parts_labor'],
  ['Coque de rétroviseur', 'parts_labor'],
  ['Rétroviseur intérieur', 'parts_labor'],
  ['Vérin de coffre', 'parts_labor'],
  ['Pare-boue', 'parts_labor'],
  ['Pare-choc', 'parts_labor'],
  ['Barillet de porte', 'parts_labor'],
  ['Joint de porte', 'parts_labor'],
  ['Joint de pare brise', 'parts_labor'],
  ['Serrure de hayon', 'parts_labor'],
  ['Serrure de porte', 'parts_labor'],
  ['Poignée de porte', 'parts_labor'],
  ['Pommeau de levier de vitesse', 'parts_labor'],
  ['Pare-brise', 'parts_labor'],
  ['Pneus', 'other'],
  ['Jantes', 'other'],
];

function buildCatalogExpenseTemplateSeeds(): DefaultTemplateSeed[] {
  return BUILTIN_CATALOG_EXPENSE_ENTRIES.map(([frLabel, category], idx) => {
    const cleanFr = frLabel.trim().slice(0, 140);
    const id = `tpl_cat_${String(idx + 1).padStart(3, '0')}`;
    const labels: Record<ExpenseTemplateLang, string> = {
      fr: cleanFr,
      ru: translateAutomotiveComposite(cleanFr, 'fr', 'ru').slice(0, 140) || cleanFr,
      en: translateAutomotiveComposite(cleanFr, 'fr', 'en').slice(0, 140) || cleanFr,
      hy: translateAutomotiveComposite(cleanFr, 'fr', 'hy').slice(0, 140) || cleanFr,
      ka: translateAutomotiveComposite(cleanFr, 'fr', 'ka').slice(0, 140) || cleanFr,
    };
    return {
      id,
      category,
      labels,
    };
  });
}

const DEFAULT_EXPENSE_TEMPLATE_SEEDS: DefaultTemplateSeed[] = [
  ...CORE_DEFAULT_EXPENSE_TEMPLATE_SEEDS,
  ...buildCatalogExpenseTemplateSeeds(),
];

export const DEFAULT_EXPENSE_TEMPLATE_IDS = new Set(
  DEFAULT_EXPENSE_TEMPLATE_SEEDS.map((s) => s.id)
);

export function sanitizeTemplateCategory(raw?: string, fallback = 'other'): string {
  const trimmed = String(raw || '').trim();
  if (VALID_CATEGORY_REGEX.test(trimmed)) return trimmed;
  return VALID_CATEGORY_REGEX.test(fallback) ? fallback : 'other';
}

export function sanitizeTemplateTranslations(
  rawLabels: unknown,
  fallbackLabel = ''
): ExpenseTemplateTranslations | undefined {
  if (!rawLabels || typeof rawLabels !== 'object') {
    return fallbackLabel ? { fr: fallbackLabel } : undefined;
  }
  const src = rawLabels as Record<string, unknown>;
  const out: ExpenseTemplateTranslations = {};
  for (const langKey of TEMPLATE_TRANSLATION_LANGS) {
    const val = typeof src[langKey] === 'string' ? src[langKey].trim().slice(0, 140) : '';
    if (val) {
      out[langKey] = val;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function getTemplateDisplayLabel(
  tpl: Pick<ExpenseTemplateItem, 'label' | 'labels'>,
  lang: Language
): string {
  const direct = tpl.labels?.[lang]?.trim();
  if (direct) return direct;
  const fallbackLabel = String(tpl.label || '').trim();
  if (fallbackLabel) return fallbackLabel;
  for (const key of TEMPLATE_TRANSLATION_LANGS) {
    const candidate = tpl.labels?.[key]?.trim();
    if (candidate) return candidate;
  }
  return '';
}

export function getDefaultExpenseTemplates(lang: Language): ExpenseTemplateItem[] {
  return DEFAULT_EXPENSE_TEMPLATE_SEEDS.map((seed) => ({
    id: seed.id,
    label: pickLocalized(lang, seed.labels),
    labels: { ...seed.labels },
    category: seed.category,
    sourceLang: lang,
    isDefault: true,
  }));
}

export function normalizeExpenseTemplates(raw?: unknown): ExpenseTemplateItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seenIds = new Set<string>();
  const out: ExpenseTemplateItem[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_EXPENSE_TEMPLATES; i++) {
    const item = raw[i] as Partial<ExpenseTemplateItem> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const label = String(item.label || '').trim().slice(0, 140);
    const sanitizedLabels = sanitizeTemplateTranslations(item.labels, '');
    const effectiveLabel =
      label ||
      sanitizedLabels?.fr ||
      sanitizedLabels?.ru ||
      sanitizedLabels?.en ||
      sanitizedLabels?.hy ||
      sanitizedLabels?.ka ||
      '';
    if (!effectiveLabel) continue;

    let id = String(item.id || '').trim().slice(0, 80);
    if (!id || seenIds.has(id)) {
      id = `tpl_${i + 1}_${Math.abs(hashString(effectiveLabel))}`;
      while (seenIds.has(id)) {
        id = `${id}_x`;
      }
    }
    seenIds.add(id);

    const normalizedItem: ExpenseTemplateItem = {
      id,
      label: effectiveLabel,
      category: sanitizeTemplateCategory(item.category, 'other'),
    };
    if (item.userId && typeof item.userId === 'string') normalizedItem.userId = item.userId;
    if (sanitizedLabels) normalizedItem.labels = sanitizedLabels;
    if (item.sourceLang && TEMPLATE_TRANSLATION_LANGS.includes(item.sourceLang)) {
      normalizedItem.sourceLang = item.sourceLang;
    }
    if (item.isDefault) normalizedItem.isDefault = true;
    if (item.isDeleted) normalizedItem.isDeleted = true;
    if (typeof item.createdAt === 'string') normalizedItem.createdAt = item.createdAt.slice(0, 50);
    if (typeof item.updatedAt === 'string') normalizedItem.updatedAt = item.updatedAt.slice(0, 50);
    out.push(normalizedItem);
  }
  return out;
}

export function mergeExpenseTemplatesWithDefaults(
  storedDocs: ExpenseTemplateItem[],
  lang: Language
): ExpenseTemplateItem[] {
  const byId = new Map<string, ExpenseTemplateItem>();
  const deletedDefaultIds = new Set<string>();

  for (const doc of storedDocs) {
    if (doc.isDeleted) {
      deletedDefaultIds.add(doc.id);
      continue;
    }
    byId.set(doc.id, {
      ...doc,
      label: getTemplateDisplayLabel(doc, lang) || doc.label,
    });
  }

  const customDocs: ExpenseTemplateItem[] = [];
  for (const doc of byId.values()) {
    if (!DEFAULT_EXPENSE_TEMPLATE_IDS.has(doc.id)) {
      customDocs.push(doc);
    }
  }
  customDocs.sort((a, b) => {
    const ta = new Date(a.createdAt || 0).getTime();
    const tb = new Date(b.createdAt || 0).getTime();
    return tb - ta;
  });

  const mergedDefaults: ExpenseTemplateItem[] = [];
  for (const seed of DEFAULT_EXPENSE_TEMPLATE_SEEDS) {
    if (deletedDefaultIds.has(seed.id)) continue;
    const override = byId.get(seed.id);
    if (override) {
      const mergedLabels: ExpenseTemplateTranslations = {
        ...seed.labels,
        ...(override.labels || {}),
      };
      mergedDefaults.push({
        ...override,
        labels: mergedLabels,
        label: getTemplateDisplayLabel({ label: override.label, labels: mergedLabels }, lang),
        isDefault: true,
      });
    } else {
      mergedDefaults.push({
        id: seed.id,
        label: pickLocalized(lang, seed.labels),
        labels: { ...seed.labels },
        category: seed.category,
        sourceLang: lang,
        isDefault: true,
      });
    }
  }

  return [...customDocs, ...mergedDefaults].slice(0, MAX_EXPENSE_TEMPLATES);
}

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (Math.imul(31, h) + input.charCodeAt(i)) | 0;
  }
  return h;
}

export function resolveExpenseTemplates(
  settings: Pick<GarageSettings, 'expenseTemplates'>,
  lang: Language
): ExpenseTemplateItem[] {
  if (Array.isArray(settings.expenseTemplates)) {
    return settings.expenseTemplates;
  }
  return getDefaultExpenseTemplates(lang);
}

function buildSearchHaystackForms(tpl: ExpenseTemplateItem): string[] {
  const candidates = new Set<string>();
  const rawValues: string[] = [tpl.label];
  if (tpl.labels) {
    for (const langKey of TEMPLATE_TRANSLATION_LANGS) {
      const val = tpl.labels[langKey];
      if (val) rawValues.push(val);
    }
  }
  for (const val of rawValues) {
    const folded = foldDiacritics(val);
    if (folded) candidates.add(folded);
    const asLatin = foldDiacritics(cyrillicToLatin(val));
    if (asLatin) candidates.add(asLatin);
    const asCyr = foldDiacritics(latinToCyrillic(val));
    if (asCyr) candidates.add(asCyr);
    const phonetic = normalizePhoneticLatin(val);
    if (phonetic) candidates.add(phonetic);
  }
  return Array.from(candidates);
}

export function matchesTemplateSearch(tpl: ExpenseTemplateItem, rawQuery: string): boolean {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return true;

  const queryForms = new Set<string>();
  const folded = foldDiacritics(trimmed);
  if (folded) queryForms.add(folded);
  const qCyr = foldDiacritics(latinToCyrillic(trimmed));
  if (qCyr) queryForms.add(qCyr);
  const qLat = foldDiacritics(cyrillicToLatin(trimmed));
  if (qLat) queryForms.add(qLat);
  const qPhon = normalizePhoneticLatin(trimmed);
  if (qPhon) queryForms.add(qPhon);

  const haystack = buildSearchHaystackForms(tpl);

  // Any variant's tokens must all match at least one haystack representation
  return Array.from(queryForms).some((variant) => {
    const tokens = variant.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return false;
    return tokens.every((tok) => haystack.some((hay) => hay.includes(tok)));
  });
}

export function filterAndLimitExpenseTemplates(
  templates: ExpenseTemplateItem[],
  query: string,
  maxVisible: number = MAX_VISIBLE_QUICK_TEMPLATES
): { filtered: ExpenseTemplateItem[]; visible: ExpenseTemplateItem[] } {
  const filtered = String(query || '').trim()
    ? templates.filter((tpl) => matchesTemplateSearch(tpl, query))
    : templates;

  return {
    filtered,
    visible: filtered.slice(0, Math.max(1, maxVisible)),
  };
}

export function addExpenseTemplate(
  list: ExpenseTemplateItem[],
  input: {
    label: string;
    category?: string;
    lang?: Language;
    labels?: ExpenseTemplateTranslations;
    userId?: string;
  }
):
  | { ok: true; list: ExpenseTemplateItem[]; added: ExpenseTemplateItem }
  | { ok: false; errorCode: 'empty' | 'duplicate' | 'limit_reached' } {
  const label = String(input.label || '').trim().slice(0, 140);
  if (!label) {
    return { ok: false, errorCode: 'empty' };
  }
  if (list.length >= MAX_EXPENSE_TEMPLATES) {
    return { ok: false, errorCode: 'limit_reached' };
  }
  const normalized = foldDiacritics(label);
  const isDuplicate = list.some((item) => {
    if (foldDiacritics(item.label.trim()) === normalized) return true;
    if (item.labels) {
      return TEMPLATE_TRANSLATION_LANGS.some(
        (k) => item.labels?.[k] && foldDiacritics(item.labels[k]!.trim()) === normalized
      );
    }
    return false;
  });
  if (isDuplicate) {
    return { ok: false, errorCode: 'duplicate' };
  }

  const category = sanitizeTemplateCategory(input.category, 'other');
  const existingIds = new Set(list.map((i) => i.id));
  let id = `tpl_custom_${Date.now().toString(36)}_${Math.abs(hashString(label)).toString(36)}`;
  while (existingIds.has(id)) {
    id = `${id}_1`;
  }

  const auto = autoTranslateTemplateLabel(label, input.lang || 'fr');
  const mergedLabels: ExpenseTemplateTranslations = {
    ...auto.labels,
    ...(sanitizeTemplateTranslations(input.labels) || {}),
  };
  const now = new Date().toISOString();

  const added: ExpenseTemplateItem = {
    id,
    ...(input.userId ? { userId: input.userId } : {}),
    label,
    labels: mergedLabels,
    category,
    sourceLang: auto.sourceLang,
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    list: [added, ...list],
    added,
  };
}

export function updateExpenseTemplateTranslations(
  list: ExpenseTemplateItem[],
  id: string,
  patch: {
    labels?: Partial<Record<ExpenseTemplateLang, string>>;
    category?: string;
    activeLang?: Language;
  }
): ExpenseTemplateItem[] {
  const now = new Date().toISOString();
  return list.map((item) => {
    if (item.id !== id) return item;
    const nextLabels: ExpenseTemplateTranslations = { ...(item.labels || {}) };
    if (patch.labels) {
      for (const langKey of TEMPLATE_TRANSLATION_LANGS) {
        if (patch.labels[langKey] !== undefined) {
          const val = String(patch.labels[langKey] || '').trim().slice(0, 140);
          if (val) {
            nextLabels[langKey] = val;
          } else {
            delete nextLabels[langKey];
          }
        }
      }
    }
    const nextCategory =
      patch.category !== undefined
        ? sanitizeTemplateCategory(patch.category, item.category)
        : item.category;
    const nextFallback =
      (patch.activeLang && nextLabels[patch.activeLang]) ||
      nextLabels[item.sourceLang || 'fr'] ||
      nextLabels.ru ||
      nextLabels.fr ||
      nextLabels.en ||
      item.label;
    return {
      ...item,
      label: nextFallback,
      labels: nextLabels,
      category: nextCategory,
      updatedAt: now,
    };
  });
}

export function removeExpenseTemplate(
  list: ExpenseTemplateItem[],
  id: string
): ExpenseTemplateItem[] {
  return list.filter((item) => item.id !== id);
}

const KNOWN_CATEGORY_SYNONYMS: { category: string; keywords: string[] }[] = [
  { category: 'fuel', keywords: ['fuel', 'carburant', 'топливо', 'бензин', 'заправк', 'essence'] },
  { category: 'fluids', keywords: ['fluids', 'fluid', 'fluide', 'fluides', 'liquide', 'liquides', 'жидкост', 'смазк', 'антифриз', 'масла'] },
  { category: 'transport', keywords: ['transport', 'эвакуатор', 'доставк', 'перегон', 'convoyage', 'depann', 'dépanneuse'] },
  { category: 'parts_labor', keywords: ['parts_labor', 'запчаст', 'ремонт', 'сервис', 'масло', 'грм', 'шин', 'покрыш', 'тормоз', 'диагностик', 'piece', 'pièce', 'reparation', 'réparation', 'atelier', 'vidange', 'pneu', 'frein'] },
  { category: 'controle_technique', keywords: ['controle_technique', 'техосмотр', 'contrôle technique', 'controle technique', 'ct'] },
  { category: 'detailing', keywords: ['detailing', 'мойк', 'химчистк', 'полировк', 'детейлинг', 'lavage', 'nettoyage'] },
  { category: 'admin', keywords: ['admin', 'документ', 'оформлен', 'carte grise', 'siv', 'госпошлин', 'админ'] },
  { category: 'insurance', keywords: ['insurance', 'страхов', 'assurance'] },
  { category: 'other', keywords: ['other', 'проч', 'другое', 'autre'] },
];

export function inferCategoryFromHint(rawCategoryHint: string, fallback = 'other'): string {
  const cleaned = String(rawCategoryHint || '').trim().toLowerCase();
  if (!cleaned) return sanitizeTemplateCategory(fallback, 'other');
  if (VALID_CATEGORY_REGEX.test(cleaned)) {
    for (const entry of KNOWN_CATEGORY_SYNONYMS) {
      if (entry.category === cleaned) return entry.category;
    }
  }
  for (const entry of KNOWN_CATEGORY_SYNONYMS) {
    if (entry.keywords.some((kw) => cleaned === kw || cleaned.includes(kw))) {
      return entry.category;
    }
  }
  return VALID_CATEGORY_REGEX.test(rawCategoryHint.trim())
    ? rawCategoryHint.trim()
    : sanitizeTemplateCategory(fallback, 'other');
}

export function parseBulkExpenseTemplates(
  rawText: string,
  defaultCategory = 'other'
): { label: string; category: string }[] {
  const safeDefault = sanitizeTemplateCategory(defaultCategory, 'other');
  const lines = String(rawText || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  const parsed: { label: string; category: string }[] = [];

  for (const rawLine of lines) {
    const cleanedLine = rawLine
      .replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '')
      .trim();
    if (!cleanedLine) continue;

    let labelPart = cleanedLine;
    let categoryPart = '';

    const delimMatch = cleanedLine.match(/^(.+?)\s*(?:[;|\t]|,(?=\s*[a-zA-Zа-яА-ЯёЁ_\-\s]{0,40}$))\s*(.*)$/);
    if (delimMatch) {
      labelPart = delimMatch[1].trim().replace(/^["']|["']$/g, '');
      categoryPart = delimMatch[2].trim().replace(/^["']|["']$/g, '');
    } else {
      labelPart = cleanedLine.replace(/^["']|["']$/g, '').trim();
    }

    const lowerLabel = labelPart.toLowerCase();
    const lowerCat = categoryPart.toLowerCase();
    if (
      (lowerLabel === 'название' || lowerLabel === 'шаблон' || lowerLabel === 'label' || lowerLabel === 'name' || lowerLabel === 'nom' || lowerLabel === 'title' || lowerLabel === 'description' || lowerLabel === 'libellé' || lowerLabel === 'libelle') &&
      (!lowerCat || lowerCat === 'категория' || lowerCat === 'category' || lowerCat === 'catégorie' || lowerCat === 'categorie')
    ) {
      continue;
    }

    const finalLabel = labelPart.slice(0, 140).trim();
    if (!finalLabel) continue;

    const category = categoryPart
      ? inferCategoryFromHint(categoryPart, safeDefault)
      : safeDefault;

    parsed.push({ label: finalLabel, category });
  }

  return parsed;
}

export function bulkAddExpenseTemplates(
  list: ExpenseTemplateItem[],
  rawText: string,
  defaultCategory = 'other',
  lang: Language = 'fr',
  userId?: string
): {
  list: ExpenseTemplateItem[];
  addedItems: ExpenseTemplateItem[];
  addedCount: number;
  skippedDuplicates: number;
  limitTruncated: number;
} {
  const candidates = parseBulkExpenseTemplates(rawText, defaultCategory);
  const existingLabels = new Set<string>();
  for (const item of list) {
    existingLabels.add(foldDiacritics(item.label.trim()));
    if (item.labels) {
      for (const k of TEMPLATE_TRANSLATION_LANGS) {
        if (item.labels[k]) existingLabels.add(foldDiacritics(item.labels[k]!.trim()));
      }
    }
  }
  const existingIds = new Set(list.map((i) => i.id));

  const newItems: ExpenseTemplateItem[] = [];
  let skippedDuplicates = 0;
  let limitTruncated = 0;
  const now = new Date().toISOString();

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const norm = foldDiacritics(candidate.label);
    if (existingLabels.has(norm)) {
      skippedDuplicates += 1;
      continue;
    }
    if (list.length + newItems.length >= MAX_EXPENSE_TEMPLATES) {
      limitTruncated += 1;
      continue;
    }
    existingLabels.add(norm);
    let id = `tpl_imp_${Date.now().toString(36)}_${i}_${Math.abs(hashString(candidate.label)).toString(36)}`;
    while (existingIds.has(id)) {
      id = `${id}_1`;
    }
    existingIds.add(id);

    const auto = autoTranslateTemplateLabel(candidate.label, lang);
    const localizedPrimary = auto.labels[lang]?.trim() || candidate.label;
    newItems.push({
      id,
      ...(userId ? { userId } : {}),
      label: localizedPrimary,
      labels: auto.labels,
      category: candidate.category,
      sourceLang: auto.sourceLang,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    list: [...newItems, ...list],
    addedItems: newItems,
    addedCount: newItems.length,
    skippedDuplicates,
    limitTruncated,
  };
}

export interface ExpenseTemplateDraft {
  sourceLabel: string;
  sourceLang: ExpenseTemplateLang;
  category: string;
  labels: Record<ExpenseTemplateLang, string>;
}

export function buildExpenseTemplateDraft(
  list: ExpenseTemplateItem[],
  input: {
    label: string;
    category?: string;
    lang?: Language;
  }
):
  | { ok: true; draft: ExpenseTemplateDraft }
  | { ok: false; errorCode: 'empty' | 'duplicate' | 'limit_reached' } {
  const cleanLabel = String(input.label || '').trim().slice(0, 140);
  if (!cleanLabel) {
    return { ok: false, errorCode: 'empty' };
  }
  if (list.length >= MAX_EXPENSE_TEMPLATES) {
    return { ok: false, errorCode: 'limit_reached' };
  }

  const normalized = foldDiacritics(cleanLabel);
  const isDuplicate = list.some((item) => {
    if (foldDiacritics(item.label.trim()) === normalized) return true;
    if (item.labels) {
      return TEMPLATE_TRANSLATION_LANGS.some(
        (k) => item.labels?.[k] && foldDiacritics(item.labels[k]!.trim()) === normalized
      );
    }
    return false;
  });
  if (isDuplicate) {
    return { ok: false, errorCode: 'duplicate' };
  }

  const sourceLang = detectTemplateInputLanguage(cleanLabel, input.lang || 'fr');
  const labels: Record<ExpenseTemplateLang, string> = {
    ru: '',
    fr: '',
    en: '',
    hy: '',
    ka: '',
  };
  labels[sourceLang] = cleanLabel;

  return {
    ok: true,
    draft: {
      sourceLabel: cleanLabel,
      sourceLang,
      category: sanitizeTemplateCategory(input.category, 'other'),
      labels,
    },
  };
}

export function commitExpenseTemplateDraft(
  list: ExpenseTemplateItem[],
  draft: {
    labels: Partial<Record<ExpenseTemplateLang, string>>;
    category?: string;
    sourceLang?: ExpenseTemplateLang;
    lang?: Language;
    userId?: string;
  }
):
  | { ok: true; list: ExpenseTemplateItem[]; added: ExpenseTemplateItem }
  | { ok: false; errorCode: 'empty' | 'duplicate' | 'limit_reached' } {
  if (list.length >= MAX_EXPENSE_TEMPLATES) {
    return { ok: false, errorCode: 'limit_reached' };
  }

  const sanitized = sanitizeTemplateTranslations(draft.labels, '');
  if (!sanitized) {
    return { ok: false, errorCode: 'empty' };
  }

  const preferredLang = draft.lang || 'fr';
  const primaryLabel =
    sanitized[preferredLang] ||
    (draft.sourceLang && sanitized[draft.sourceLang]) ||
    sanitized.ru ||
    sanitized.fr ||
    sanitized.en ||
    sanitized.hy ||
    sanitized.ka ||
    '';

  if (!primaryLabel) {
    return { ok: false, errorCode: 'empty' };
  }

  const normalizedPrimary = foldDiacritics(primaryLabel);
  const normalizedSource =
    draft.sourceLang && sanitized[draft.sourceLang]
      ? foldDiacritics(sanitized[draft.sourceLang]!)
      : normalizedPrimary;

  const isDuplicate = list.some((item) => {
    const itemNorm = foldDiacritics(item.label.trim());
    if (itemNorm === normalizedPrimary || itemNorm === normalizedSource) return true;
    if (item.labels) {
      return TEMPLATE_TRANSLATION_LANGS.some((k) => {
        const val = item.labels?.[k]?.trim();
        if (!val) return false;
        const normVal = foldDiacritics(val);
        return normVal === normalizedPrimary || normVal === normalizedSource;
      });
    }
    return false;
  });

  if (isDuplicate) {
    return { ok: false, errorCode: 'duplicate' };
  }

  const category = sanitizeTemplateCategory(draft.category, 'other');
  const existingIds = new Set(list.map((i) => i.id));
  let id = `tpl_custom_${Date.now().toString(36)}_${Math.abs(hashString(primaryLabel)).toString(36)}`;
  while (existingIds.has(id)) {
    id = `${id}_1`;
  }

  const now = new Date().toISOString();
  const added: ExpenseTemplateItem = {
    id,
    ...(draft.userId ? { userId: draft.userId } : {}),
    label: primaryLabel,
    labels: sanitized,
    category,
    sourceLang: draft.sourceLang && TEMPLATE_TRANSLATION_LANGS.includes(draft.sourceLang)
      ? draft.sourceLang
      : detectTemplateInputLanguage(primaryLabel, preferredLang),
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    list: [added, ...list],
    added,
  };
}

