import { ExpenseTemplateLang } from '../types/garage';

export interface GlossaryEntry {
  labels: Record<ExpenseTemplateLang, string>;
  aliases: string[];
}

export function foldDiacritics(input: string): string {
  return String(input || '')
    .replace(/[’`']/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'ae')
    .toLowerCase();
}

function g(
  fr: string,
  ru: string,
  en: string,
  hy: string,
  ka: string,
  extraAliases: string[] = []
): GlossaryEntry {
  const aliases = Array.from(
    new Set([fr, ru, en, hy, ka, ...extraAliases].map((s) => s.trim()).filter(Boolean))
  );
  return {
    labels: { fr, ru, en, hy, ka },
    aliases,
  };
}

export const AUTOMOTIVE_GLOSSARY: GlossaryEntry[] = [
  // --- Wheels, Tires & Alignment ---
  g('Pneu', 'Покрышка', 'Tire', 'Անվադող', 'საბურավი', ['покрышка', 'покрышку', 'покрышки', 'покрышек', 'шина', 'резина', 'tyre']),
  g('Pneus', 'Шины', 'Tires', 'Անվադողեր', 'საბურավები', ['шины', 'tyres']),
  g('Jante', 'Диск колёсный', 'Wheel rim', 'Անվահեծ', 'დისკი', ['литой диск', 'колесный диск', 'jantes', 'rim']),
  g('Équilibrage des roues', 'Балансировка колёс', 'Wheel balancing', 'Անիվների բալանսավորում', 'ბორბლების ბალანსირება', ['балансировка', 'балансировка колес', 'equilibrage']),
  g('Géométrie / Parallélisme', 'Развал-схождение', 'Wheel alignment', 'Անիվների բացվածք', 'თვლების შეყრა-განშლა', ['развал-схождение', 'развал схождение', 'сход-развал', 'geometrie', 'parallelisme']),
  g('Valve de roue', 'Ниппель / Вентиль колеса', 'Tire valve', 'Անվադողի փական', 'ბორბლის სარქველი', ['вентиль колеса', 'ниппель']),
  g('Capteur TPMS', 'Датчик давления шин (TPMS)', 'TPMS tire pressure sensor', 'Անվադողերի ճնշման տվիչ (TPMS)', 'საბურავის წნევის სენსორი (TPMS)', ['датчик давления в шинах', 'capteur pression pneu']),
  g('Boulon de roue', 'Колёсный болт', 'Wheel bolt', 'Անիվի հեղույս', 'ბორბლის ჭანჭიკი', ['болт колеса', 'goujon de roue', 'écrou de roue']),
  g('Enjoliveur', 'Колпак колеса', 'Wheel cover / Hubcap', 'Անիվի կափարիչ', 'ბორბლის ხუფი', ['колпак колеса']),
  g('Roue de secours', 'Запасное колесо', 'Spare wheel', 'Պահեստային անիվ', 'სათადარიგო ბორბალი', ['запаска']),

  // --- Fuel, Transport, Services, Docs ---
  g('Carburant', 'Топливо', 'Fuel', 'Վառելիք', 'საწვავი', ['заправка', 'дозаправка', 'бензин', 'солярка', 'essence', 'gazole']),
  g('Dépanneuse / Remorquage', 'Эвакуатор', 'Tow truck', 'Էվակուատոր', 'ევაკուატორი', ['эвакуация', 'depanneuse', 'remorquage', 'towing']),
  g('Transport / Convoyage', 'Доставка / Перегон', 'Transport / Delivery', 'Տեղափոխում', 'ტრანსპორტირება', ['доставка', 'перегон', 'автовоз', 'transport', 'convoyage', 'livraison']),
  g('Vidange', 'Замена масла', 'Oil change', 'Յուղի փոխարինում', 'ზეთის შეცვლა', ['масло двигателя']),
  g('Lavage & nettoyage', 'Мойка', 'Car wash', 'Լվացում', 'რეცხვა', ['автомойка', 'lavage', 'nettoyage', 'wash']),
  g('Nettoyage intérieur / Pressing', 'Химчистка салона', 'Interior detailing', 'Սրահի քիմմաքրում', 'სალონის ქიმწმენდა', ['химчистка', 'pressing', 'nettoyage interieur']),
  g('Polissage / Lustrage', 'Полировка', 'Polishing', 'Փայլեցում', 'პოლირება', ['полная полировка', 'lustrage', 'polissage']),
  g('Polissage des phares', 'Полировка фар', 'Headlight polishing', 'Լուսարձակների փայլեցում', 'ფარების პოლირება', ['renovation phares', 'lustrage phares', 'headlight restoration']),
  g('Carrosserie & Peinture', 'Кузовные работы и покраска', 'Bodywork & Paint', 'Թափքի աշխատանք և ներկում', 'ძარის სამუშაოები და შეღებვა', ['покраска', 'кузов', 'кузовной ремонт', 'carrosserie', 'peinture', 'paint']),
  g('Contrôle technique', 'Техосмотр', 'Technical inspection', 'Տեխզննում', 'ტექდათვალიერება', ['диагностическая карта', 'ct', 'mot']),
  g('Diagnostic électronique', 'Компьютерная диагностика', 'Electronic diagnostics', 'Համակարգչային ախտորոշում', 'კომპიუტერული დიაგნოსტიკა', ['диагностика', 'diagnostic', 'diagnostique', 'diagnostics', 'obd']),
  g('Assurance', 'Страховка', 'Insurance', 'Ապահովագրություն', 'დაზღვევა', ['осаго', 'каско']),
  g('Carte grise / Immatriculation', 'Оформление / Документы', 'Registration / Title', 'Փաստաթղթերի ձևակերպում', 'დოკუმენტების გაფორმება', ['документы', 'оформление', 'постановка на учет', 'госпошлина', 'carte grise', 'immatriculation']),
  g('Double de clé', 'Дубликат ключа', 'Spare key', 'Բանալու կրկնօրինակ', 'გასაღების დუბლიკატი', ['ключ', 'ключ зажигания', 'cle', 'key']),
  g('Parking / Gardiennage', 'Парковка / Стоянка', 'Parking / Storage', 'Կայանատեղի', 'პარკინგი', ['стоянка', 'parking', 'stationnement']),
  g('Remplacement', 'Замена', 'Replacement', 'Փոխարինում', 'შეცვლა', ['поменять', 'changement', 'change']),
  g('Réparation', 'Ремонт', 'Repair', 'Վերանորոգում', 'შეკეთება', ['починка', 'fix']),
  g('Entretien', 'Обслуживание', 'Maintenance', 'Սպասարկում', 'მომსახურება', ['то', 'сервис', 'service']),
  g('Contrôle / Vérification', 'Проверка', 'Inspection / Check', 'Ստուգում', 'შემოწმება', ['осмотр', 'controle', 'verification', 'check', 'inspection']),
  g('Montage', 'Установка / Монтаж', 'Installation / Fitting', 'Տեղադրում', 'მონტաჟი', ['установка', 'шиномонтаж', 'pose', 'installation', 'fitting']),
  g('Recharge', 'Зарядка / Заправка', 'Recharge', 'Լիցքավորում', 'დატენვა / შევსება', ['зарядка', 'доливка', 'appoint']),

  // --- Braking System ---
  g('Plaquette de frein', 'Тормозная колодка', 'Brake pad', 'Արգելակման կոճղակ', 'სამუხრუჭე ხუნდი', ['тормозная колодка']),
  g('Plaquettes de frein', 'Тормозные колодки', 'Brake pads', 'Արգելակման կոճղակներ', 'სამუხრუჭე ხუნდები', ['колодки', 'plaquettes']),
  g('Disque de frein', 'Тормозной диск', 'Brake disc', 'Արգելակման սկավառակ', 'სამუხრუჭე დისკი', ['тормозной диск', 'brake rotor']),
  g('Disques de frein', 'Тормозные диски', 'Brake discs', 'Արգելակման սկավառակներ', 'სამუხრუჭე დისკები', ['brake rotors']),
  g('Protection de disque de frein', 'Защита тормозного диска (пыльник)', 'Brake disc dust shield', 'Արգելակման սկավառակի պաշտպանիչ', 'სამუხრუჭე დისკის დამცავი', ['flasque de frein', 'tôle de protection de frein']),
  g('Tambour de frein', 'Тормозной барабан', 'Brake drum', 'Արգելակման թմբուկ', 'სამუხრუჭე დოლურა', ['барабан тормозной']),
  g('Étrier de frein', 'Тормозной суппорт', 'Brake caliper', 'Արգելակման սուպորտ', 'სამუხრუჭე სუპორტი', ['суппорт', 'etrier de frein']),
  g("Support d'étrier de frein", 'Скоба тормозного суппорта', 'Brake caliper bracket', 'Սուպորտի կրոնշտեյն', 'სუპორტის სამაგრი', ['скоба суппорта', 'support etrier']),
  g("Piston d'étrier de frein", 'Поршень тормозного суппорта', 'Brake caliper piston', 'Սուպորտի մխոց', 'სუპორტის დგუში', ['поршень суппорта']),
  g("Kit de réparation d'étrier de frein", 'Ремкомплект тормозного суппорта', 'Brake caliper repair kit', 'Սուպորտի վերանորոգման հավաքածու', 'სუპორტის სარემონტო კომპლექტი', ['ремкомплект суппорта']),
  g('Câble de frein à main', 'Трос ручного тормоза', 'Handbrake cable', 'Ձեռքի արգելակի մալուխ', 'ხელის მუხრუჭის ტროსი', ['трос ручника', 'cable frein a main']),
  g('Mâchoires de frein à main', 'Колодки ручного тормоза', 'Handbrake shoes', 'Ձեռքի արգելակի կոճղակներ', 'ხელის მუხრუჭის ხუნდები', ['колодки ручника']),
  g('Mâchoires de frein', 'Барабанные тормозные колодки', 'Brake shoes', 'Թմբուկային արգելակման կոճղակներ', 'დოლურა სამუხრუჭე ხუნდები', ['kit de frein arrière']),
  g('Cylindre de roue', 'Колёсный тормозной цилиндр', 'Wheel brake cylinder', 'Անիվի արգելակման գլան', 'ბორბლის სამუხრუჭე ცილინდრი', ['рабочий тормозной цилиндр']),
  g('Flexible de frein', 'Тормозной шланг', 'Brake hose', 'Արգելակման ճկուն խողովակ', 'სამუხრუჭე შლანგი', ['тормозной шланг']),
  g('Tuyau de frein', 'Тормозная трубка', 'Brake pipe / Brake line', 'Արգելակման խողովակ', 'სამუხრუჭე მილი', ['тормозная трубка']),
  g('Durite de dépression', 'Вакуумный шланг', 'Vacuum hose', 'Վակուումային խողովակ', 'ვაკუუმის შლანგი', ['вакуумная трубка']),
  g('Maître-cylindre', 'Главный тормозной цилиндр', 'Brake master cylinder', 'Գլխավոր արգելակման գլան', 'მთავარი სამუხრუჭე ცილინდრი', ['maitre cylindre', 'maitre-cylindre de frein', 'гтц']),
  g('Réservoir de liquide de frein', 'Бачок тормозной жидкости', 'Brake fluid reservoir', 'Արգելակման հեղուկի բաք', 'სამუხრუჭე სითხის ავზი', ['бачок тормозной']),
  g('Capteur ABS', 'Датчик ABS', 'ABS wheel speed sensor', 'ABS տվիչ', 'ABS სენსორი', ['датчик абс']),
  g('Bague ABS', 'Кольцо / гребёнка ABS', 'ABS tone ring', 'ABS օղակ', 'ABS რგოლი', ['кольцо абс']),
  g('Bloc ABS', 'Гидроблок / Блок ABS', 'ABS hydraulic unit / module', 'ABS բլոկ', 'ABS ბლოკი', ['блок абс', 'groupe hydraulique abs']),
  g('Contacteur de feux stop', 'Датчик педали тормоза (лягушка)', 'Brake light switch', 'Արգելակման լույսի անջատիչ', 'სტოპ-სიგნალის გადამრთველი', ['концевик стоп-сигнала']),
  g('Pompe à vide de frein', 'Вакуумный насос тормозной системы', 'Brake vacuum pump', 'Արգելակման վակուումային պոմպ', 'მუხრუჭის ვაკუუმური ტუმბო', ['вакуумный насос', 'pompe a vide']),
  g('Mastervac', 'Вакуумный усилитель тормозов', 'Brake booster (Mastervac)', 'Արգելակման վակուումային ուժեղացուցիչ', 'მუხრუჭის ვაკუუმური გამაძლიერებელი', ['servofrein', 'вакуумный усилитель']),
  g('Répartiteur de frein', 'Регулятор тормозных сил (колдун)', 'Brake proportioning valve', 'Արգելակման ուժերի բաշխիչ', 'სამუხრუჭე ძალების გამანაწილებელი', ['регулятор тормозных сил']),
  g("Témoin d'usure de plaquette de frein", 'Датчик износа тормозных колодок', 'Brake pad wear sensor', 'Կոճղակների մաշվածության տվիչ', 'ხუნდების ცვეთის სენსორი', ['датчик износа колодок']),

  // --- Filters & Fluids ---
  g('Filtre', 'Фильтр', 'Filter', 'Ֆիլտր', 'ფილტრი', ['фильтры', 'filtres', 'filters']),
  g('Filtre à huile', 'Масляный фильтр', 'Oil filter', 'Յուղի ֆիլտր', 'ზეთის ფილტრი', ['filtre huile']),
  g('Filtre à air', 'Воздушный фильтр', 'Air filter', 'Օդի ֆիլտր', 'ჰაერის ფილტრი', ['filtre air']),
  g("Filtre d'habitacle", 'Салонный фильтр', 'Cabin air filter', 'Սրահի ֆիլտր', 'სალონის ფილტრი', ['filtre habitacle', 'filtre dhabitacle', 'салонный фильтр']),
  g('Filtre à carburant', 'Топливный фильтр', 'Fuel filter', 'Վառելիքի ֆիլտր', 'საწვავის ფილტრი', ['filtre a gasoil', 'filtre a essence', 'filtre carburant']),
  g('Filtre boite automatique', 'Фильтр АКПП', 'Automatic transmission filter', 'Ավտոմատ փոխանցման տուփի ֆիլտր', 'ავტომატური კოლოფის ფილტრი', ['filtre boîte automatique', 'crépine boîte automatique', 'фильтр акпп']),
  g('Huile moteur', 'Моторное масло', 'Engine oil', 'Շարժիչի յուղ', 'ძრავის ზეთი', ['масло', 'huile', 'oil']),
  g('Huile pour boîte de vitesse automatique', 'Масло для АКПП (ATF)', 'Automatic transmission fluid (ATF)', 'Ավտոմատ փոխանցման տուփի յուղ', 'ავტომატური კოლოფის ზეთი', ['масло акпп', 'huile atf', 'huile bva']),
  g('Huile boîte de vitesse', 'Трансмиссионное масло (КПП)', 'Gearbox oil', 'Փոխանցման տուփի յուղ', 'გადაცემათა კოლოფის ზეთი', ['масло кпп', 'huile de boite', 'huile de pont']),
  g('Huile direction assistée', 'Жидкость ГУР', 'Power steering fluid', 'Ղեկի ուժեղացուցիչի յուղ', 'საჭის გამაძლიერებლის სითხე', ['жидкость гур', 'huile de direction assistée']),
  g('Huile hydraulique', 'Гидравлическое масло', 'Hydraulic fluid', 'Հիդրավլիկ յուղ', 'ჰიდრავლიკური ზეთი', ['гидравлическая жидкость']),
  g('Liquide de refroidissement', 'Антифриз / Охлаждающая жидкость', 'Coolant / Antifreeze', 'Հովացման հեղուկ', 'ანტიფრიზი / გამაგრილებელი სითხე', ['антифриз', 'тосол']),
  g('Liquide de frein', 'Тормозная жидкость', 'Brake fluid', 'Արգելակման հեղուկ', 'სამუხრუჭე სითხე'),
  g('Liquide lave-glace', 'Жидкость омывателя стекла', 'Windshield washer fluid', 'Ապակեմաքրման հեղուկ', 'მინასაწმენდი სითხე', ['незамерзайка', 'омывайка']),
  g('AdBlue', 'Жидкость AdBlue', 'AdBlue / DEF fluid', 'AdBlue հեղուկ', 'AdBlue სითხე', ['мочевина']),

  // --- Engine, Timing, Gaskets, Sensors ---
  g('Moteur', 'Двигатель', 'Engine', 'Շարժիչ', 'ძრავი', ['мотор']),
  g('Kit de distribution', 'Комплект ГРМ', 'Timing belt kit', 'ԳՐՄ հավաքածու', 'ძრავის ღვედის კომპლექტი', ['грм', 'комплект грм', 'kit distribution']),
  g('Courroie de distribution', 'Ремень ГРМ', 'Timing belt', 'ԳՐՄ փոկ', 'ძრავის ღვედი', ['ремень грм']),
  g('Chaîne de distribution', 'Цепь ГРМ', 'Timing chain', 'ԳՐՄ շղթա', 'ძრავის ჯაჭვი', ['цепь грм']),
  g('Tendeur de chaîne de distribution', 'Натяжитель цепи ГРМ', 'Timing chain tensioner', 'Շղթայի ձգիչ', 'ჯაჭვის დამჭიმი', ['натяжитель цепи']),
  g('Guide de chaîne de distribution', 'Успокоитель / направляющая цепи ГРМ', 'Timing chain guide', 'Շղթայի ուղղորդիչ', 'ჯაჭვის მიმმართველი'),
  g("Courroie d'accessoire", 'Приводной ремень (генератора)', 'Serpentine / Accessory belt', 'Օժանդակ փոկ', 'ამძრავი ღვედი', ['ремень генератора', 'поликлиновый ремень', 'courroie alternateur']),
  g('Galet tendeur', 'Ролик-натяжитель ремня', 'Belt tensioner pulley', 'Ձգիչ գլան', 'დამჭიმი როლიკი', ['натяжной ролик']),
  g('Galet enrouleur', 'Обводной / паразитный ролик', 'Idler pulley', 'Ուղղորդիչ գլան', 'შემოვლითი როლიკი', ['обводной ролик']),
  g('Poulie damper', 'Шкив коленвала (демпферный)', 'Crankshaft damper pulley', 'Ծնկաձև լիսեռի փոկանիվ', 'მუხლა ლილვის შკივი', ['poulie de vilebrequin', 'шкив коленвала']),
  g("Poulie d'alternateur", 'Обгонная муфта / шкив генератора', 'Alternator pulley', 'Գեներատորի փոկանիվ', 'გენერატორის შკივი', ['шкив генератора']),
  g('Pompe à eau', 'Водяной насос (помпа)', 'Water pump', 'Ջրի պոմպ', 'წყლის ტუმბო', ['помпа']),
  g('Thermostat', 'Термостат', 'Thermostat', 'Թերմոստատ', 'თერმოსტატი', ['calorstat', 'термостат']),
  g("Boîtier d'eau", 'Корпус термостата', 'Thermostat housing', 'Թերմոստատի պատյան', 'თერმოსტატის კორპუსი', ['boitier thermostat']),
  g('Joint de culasse', 'Прокладка ГБЦ', 'Cylinder head gasket', 'Գլխիկի միջադիր', 'ცილინდრის თავსახურის შუასადები', ['прокладка гбц']),
  g('Joint de cache-culbuteurs', 'Прокладка клапанной крышки', 'Valve cover gasket', 'Փականների կափարիչի միջադիր', 'სარქველების სახურავის შუასადები', ['прокладка клапанной крышки']),
  g("Joint de carter d'huile", 'Прокладка поддона картера', 'Oil pan gasket', 'Կարտերի միջադիր', 'კარტერის შუასადები', ['прокладка поддона']),
  g('Joint spi', 'Сальник', 'Oil seal / Shaft seal', 'Սալնիկ', 'ჩობალი', ['сальник', 'joint detancheite']),
  g('Joint spi de vilebrequin', 'Сальник коленвала', 'Crankshaft oil seal', 'Ծնկաձև լիսեռի սալնիկ', 'მუხლა ლილვის ჩობალი', ['сальник коленвала']),
  g("Joint spi d'arbre à cames", 'Сальник распредвала', 'Camshaft oil seal', 'Բաշխիչ լիսեռի սալնիկ', 'გამანაწილებელი ლილვის ჩობალი', ['сальник распредвала']),
  g('Joint de collecteur', 'Прокладка коллектора', 'Manifold gasket', 'Կոլեկտորի միջադիր', 'კოლექტორის შუასადები', ['прокладка коллектора']),
  g("Joint d'injecteur", 'Уплотнительная шайба / кольцо форсунки', 'Injector seal', 'Ներարկիչի միջադիր', 'ინჟექტორის შუასადები', ['шайба форсунки']),
  g('Pochette de joints moteur', 'Комплект прокладок двигателя', 'Engine gasket set', 'Շարժիչի միջադիրների հավաքածու', 'ძრავის შუასადებების კომპლექტი'),
  g("Carter d'huile", 'Поддон картера двигателя', 'Oil pan / Sump', 'Յուղի կարտեր', 'ზეთის კარტერი', ['поддон двигателя']),
  g('Bouchon de vidange', 'Сливная пробка поддона', 'Oil drain plug', 'Յուղի դատարկման խցան', 'ზეთის სადრენაჟე საცობი', ['пробка поддона']),
  g("Jauge d'huile", 'Щуп уровня масла', 'Oil dipstick', 'Յուղի չափիչ', 'ზეთის საზომი ჩხირი', ['щуп масла']),
  g('Culasse', 'Головка блока цилиндров (ГБЦ)', 'Cylinder head', 'Գլանների բլոկի գլխիկ', 'ცილინდრების ბლოკის თავსახური', ['гбц']),
  g('Vis de culasse', 'Болты ГБЦ', 'Cylinder head bolts', 'Գլխիկի հեղույսներ', 'თავსახურის ჭანჭიკები'),
  g('Piston', 'Поршень двигателя', 'Engine piston', 'Շարժիչի մխոց', 'ძრავის დგუში'),
  g('Segment de piston', 'Поршневые кольца', 'Piston rings', 'Մխոցային օղակներ', 'დგუშის რგოლები'),
  g('Bielle', 'Шатун', 'Connecting rod', 'Շարժաթև', 'ბარბაცა'),
  g('Coussinet de bielle', 'Шатунные вкладыши', 'Connecting rod bearings', 'Շարժաթևի ներդիրներ', 'ბარბაცას სადებები'),
  g('Coussinet de vilebrequin', 'Коренные вкладыши коленвала', 'Main crankshaft bearings', 'Ծնկաձև լիսեռի ներդիրներ', 'მუხლა ლილვის სადებები'),
  g('Vilebrequin', 'Коленчатый вал (коленвал)', 'Crankshaft', 'Ծնկաձև լիսեռ', 'მუხლა ლილვი'),
  g('Arbre à cames', 'Распределительный вал (распредвал)', 'Camshaft', 'Բաշխիչ լիսեռ', 'გამანაწილებელი ლილვი'),
  g('Soupape', 'Клапан двигателя', 'Engine valve', 'Շարժիչի փական', 'ძრავის სარქველი', ['клапаны']),
  g('Poussoir hydraulique', 'Гидрокомпенсатор', 'Hydraulic tappet / lifter', 'Հիդրոկոմպենսատոր', 'ჰიდროკომპენსატორი'),
  g('Culbuteur', 'Коромысло клапана (рокер)', 'Rocker arm', 'Լծակ', 'მხარი'),
  g('Support moteur', 'Опора / Подушка двигателя', 'Engine mount', 'Շարժիչի հենարան', 'ძრავის ბალიში / საყრდენი', ['подушка двигателя', 'silentbloc moteur']),
  g('Vanne EGR', 'Клапан EGR', 'EGR valve', 'EGR փական', 'EGR სარქველი', ['клапан егр']),
  g('Refroidisseur EGR', 'Радиатор / охладитель EGR', 'EGR cooler', 'EGR հովացուցիչ', 'EGR გამაგრილებელი'),
  g('Boîtier papillon', 'Дроссельная заслонка', 'Throttle body', 'Դրոսելային փական', 'დროსელის სარქველი', ['дроссельная заслонка']),
  g("Débitmètre d'air", 'Датчик массового расхода воздуха (ДМРВ)', 'Mass air flow sensor (MAF)', 'Օդի ծախսաչափ', 'ჰაერის ხარჯმზომი (MAF)', ['дмрв']),
  g('Capteur PMH', 'Датчик положения коленвала (ДПКВ)', 'Crankshaft position sensor', 'Ծնկաձև լիսեռի տվիչ', 'მუხლა ლილვის სენსორი', ['датчик коленвала', 'capteur vilebrequin']),
  g("Capteur d'arbre à cames", 'Датчик положения распредвала (ДПРВ)', 'Camshaft position sensor', 'Բաշխիչ լիսեռի տվիչ', 'გამანაწილებელი ლილვის სენსორი', ['датчик распредвала']),
  g('Capteur de pression', 'Датчик давления', 'Pressure sensor', 'Ճնշման տվիչ', 'წნევის სენსორი', ['capteur pression']),
  g('Capteur de pression de suralimentation', 'Датчик давления наддува (MAP)', 'Boost / MAP sensor', 'Ճնշման տվիչ (MAP)', 'წნევის სენსორი (MAP)', ['capteur map']),
  g('Sonde lambda', 'Лямбда-зонд (кислородный датчик)', 'Oxygen / Lambda sensor', 'Լյամբդա զոնդ', 'ლამბდა ზონდი', ['кислородный датчик']),
  g('Capteur de cliquetis', 'Датчик детонации', 'Knock sensor', 'Դետոնացիայի տվիչ', 'დეტონაციის სენსორი'),
  g('Sonde de température', 'Датчик температуры', 'Temperature sensor', 'Ջերմաստիճանի տվիչ', 'ტემპერატურის სენსორი', ["sonde de température d'eau"]),
  g("Manocontact de pression d'huile", 'Датчик давления масла', 'Oil pressure switch', 'Յուղի ճնշման տվիչ', 'ზეთის წნევის სენსორი', ["capteur de pression d'huile"]),
  g("Reniflard d'huile", 'Клапан вентиляции картерных газов (КВКГ)', 'PCV / Crankcase breather valve', 'Կարտերային գազերի փական', 'კარტერის გაზების სარქველი', ['séparateur dhuile']),
  g('Turbo', 'Турбина', 'Turbocharger', 'Տուրբին', 'ტურბინა', ['турбо', 'turbocompresseur']),
  g('Durite de turbo', 'Патрубок турбины', 'Turbo hose', 'Տուրբինի խողովակ', 'ტურბინის შლანგი', ['durite intercooler']),
  g('Intercooler', 'Интеркулер', 'Intercooler', 'Ինտերկուլեր', 'ინტერქულერი', ["échangeur d'air"]),
  g("Collecteur d'admission", 'Впускной коллектор', 'Intake manifold', 'Ներծծման կոլեկտոր', 'შემშვები კოლექტორი'),
  g("Collecteur d'échappement", 'Выпускной коллектор', 'Exhaust manifold', 'Արտանետման կոլեկտոր', 'გამშვები კოლექტორი'),

  // --- Fuel & Ignition ---
  g('Injecteur', 'Форсунка', 'Fuel injector', 'Ներարկիչ', 'ინჟექტორი', ['форсунки', 'injecteurs']),
  g("Rampe d'injection", 'Топливная рампа', 'Fuel rail', 'Վառելիքի ռամպա', 'საწვავის რეიკა'),
  g('Pompe à carburant', 'Топливный насос', 'Fuel pump', 'Վառելիքի պոմպ', 'საწვავის ტუმბო', ['pompe de gavage', 'бензонасос']),
  g('Pompe haute pression', 'ТНВД (топливный насос высокого давления)', 'High pressure fuel pump', 'Բարձր ճնշման պոմպ', 'მაღალი წნევის ტუმბო', ['pompe hp', 'тнвд']),
  g('Régulateur de pression de carburant', 'Регулятор давления топлива', 'Fuel pressure regulator', 'Վառելիքի ճնշման կարգավորիչ', 'საწვავის წნევის რეგულატორი'),
  g("Bougies d'allumage", 'Свечи зажигания', 'Spark plugs', 'Այրման մոմեր', 'აალების სანთლები', ['свечи', 'свеча', 'bougie dallumage']),
  g('Bougie de préchauffage', 'Свеча накаливания', 'Glow plug', 'Նախատաքացման մոմ', 'გახურების სანთელი', ['bougies de préchauffage', 'свечи накала']),
  g("Bobine d'allumage", 'Катушка зажигания', 'Ignition coil', 'Այրման կոճ', 'აალების კოჭა', ['катушка зажигания']),
  g("Faisceau d'allumage", 'Высоковольтные провода зажигания', 'Ignition leads / wires', 'Այրման լարեր', 'აალების სადენები'),
  g('Boîtier de préchauffage', 'Реле / блок свечей накала', 'Glow plug relay', 'Նախատաքացման ռելե', 'გახურების რელე', ['relais de préchauffage']),
  g('Réservoir de carburant', 'Топливный бак', 'Fuel tank', 'Վառելիքի բաք', 'საწვავის ავზი'),
  g('Bouchon de réservoir', 'Крышка топливного бака', 'Fuel cap', 'Վառելիքի բաքի կափարիչ', 'საწვავის ავზის ხუფი'),

  // --- Cooling & AC ---
  g('Radiateur', 'Радиатор', 'Radiator', 'Ռադիատոր', 'რადიატორი', ['radiateur moteur', 'radiateur de refroidissement']),
  g('Radiateur de chauffage', 'Радиатор печки (отопителя)', 'Heater core', 'Ջեռուցման ռադիատոր', 'გათბობის რადიატორი', ['радиатор печки']),
  g('Ventilateur moteur', 'Вентилятор охлаждения двигателя', 'Radiator cooling fan', 'Շարժիչի հովացման օդափոխիչ', 'ძრავის გაგრილების ვენტილატორი', ['motoventilateur']),
  g("Pulseur d'air habitacle", 'Вентилятор печки салона', 'Cabin blower motor', 'Սրահի օդափոխիչ', 'სალონის ვენტილატორი', ['моторчик печки']),
  g('Résistance de chauffage', 'Резистор / ёжик печки', 'Blower motor resistor', 'Ջեռուցման դիմադրություն', 'გათბობის რეზისტორი'),
  g("Vase d'expansion", 'Расширительный бачок', 'Coolant expansion tank', 'Ընդարձակման բաք', 'გამაფართოებელი ავზი', ['расширительный бачок']),
  g("Bouchon de vase d'expansion", 'Крышка расширительного бачка', 'Coolant reservoir cap', 'Ընդարձակման բաքի կափարիչ', 'გამაფართოებელი ავზის ხუფი'),
  g('Durite de refroidissement', 'Патрубок системы охлаждения', 'Coolant hose', 'Հովացման խողովակ', 'გაგრილების შლანგი', ['durite radiateur']),
  g('Climatisation', 'Кондиционер', 'Air conditioning', 'Օդորակիչ', 'კონდიციონერი', ['кондиционер', 'заправка кондиционера', 'clim', 'ac recharge']),
  g('Compresseur de climatisation', 'Компрессор кондиционера', 'AC compressor', 'Օդորակիչի կոմպրեսոր', 'კონდიციონერის კომპრესორი', ['компрессор кондиционера']),
  g('Condenseur de climatisation', 'Радиатор (конденсор) кондиционера', 'AC condenser', 'Օդորակիչի կոնդենսատոր', 'კონდიციონერის კონდენსატორი', ['радиатор кондиционера']),
  g('Évaporateur de climatisation', 'Испаритель кондиционера', 'AC evaporator', 'Օդորակիչի գոլորշիացուցիչ', 'კონდიციონერის ამაორთქლებელი'),
  g('Détendeur de climatisation', 'ТРВ кондиционера', 'AC expansion valve', 'Օդորակիչի փական', 'კონდიციონერის სარქველი'),
  g('Pressostat de climatisation', 'Датчик давления кондиционера', 'AC pressure switch', 'Օդորակիչի ճնշման տվիչ', 'კონდიციონერის წნევის სენსორი'),
  g('Bouteille déshydratante', 'Осушитель кондиционера', 'AC receiver drier', 'Օդորակիչի չորացուցիչ', 'კონდიციონერის გამშრობი', ['filtre déshydratant']),

  // --- Clutch & Transmission ---
  g('Embrayage', 'Сцепление', 'Clutch', 'Սեղմակ', 'გადაბმულობა', ['комплект сцепления', "kit d'embrayage", 'kit embrayage']),
  g("Disque d'embrayage", 'Диск сцепления', 'Clutch disc', 'Սեղմակի սկավառակ', 'გადაბმულობის დისკი'),
  g("Mécanisme d'embrayage", 'Корзина сцепления', 'Clutch pressure plate', 'Սեղմակի զամբյուղ', 'გადაბმულობის კალათა'),
  g("Butée d'embrayage", 'Выжимной подшипник сцепления', 'Clutch release bearing', 'Սեղմակի առանցքակալ', 'გადაბმულობის საკისარი', ['выжимной подшипник']),
  g("Émetteur d'embrayage", 'Главный цилиндр сцепления', 'Clutch master cylinder', 'Սեղմակի գլխավոր գլան', 'გადაბმულობის მთავარი ცილინდრი'),
  g("Récepteur d'embrayage", 'Рабочий цилиндр сцепления', 'Clutch slave cylinder', 'Սեղմակի աշխատանքային գլան', 'გადაბმულობის მუშა ცილინდრი'),
  g("Câble d'embrayage", 'Трос сцепления', 'Clutch cable', 'Սեղմակի մալուխ', 'გადაბმულობის ტროსი'),
  g('Volant moteur', 'Маховик', 'Flywheel', 'Թափանիվ', 'მქნევარა', ['volant moteur bi-masse', 'двухмассовый маховик']),
  g('Cardan', 'Приводной вал / ШРУС (полуось)', 'Drive shaft / CV axle', 'Կարդան / Կիսաառանցք', 'ყუმბარა / ნახევარღერძი', ['arbre de transmission', 'полуось', 'шрус']),
  g('Soufflet de cardan', 'Пыльник ШРУСа', 'CV boot', 'Կիսաառանցքի փոշեկալ', 'ყუმბარის მტვერდამცავი', ['пыльник шруса']),
  g('Boîte de vitesses', 'Коробка передач', 'Gearbox', 'Փոխանցման տուփ', 'გადაცემათა კოლოფი', ['коробка передач', 'акпп', 'мкпп', 'кпп', 'transmission']),
  g('Support de boîte de vitesses', 'Опора / Подушка КПП', 'Gearbox mount', 'Փոխանցման տուփի հենարան', 'კოლოფის ბალიში', ['подушка кпп']),
  g('Tringlerie de boîte de vitesses', 'Кулиса / тяги КПП', 'Gear linkage', 'Փոխանցման տուփի մեխանիզմ', 'კოლოფის მექანიზმი', ['câble de boîte de vitesses', 'tringlerie de boîte de vitesse', 'tringlerie de boite de vitesse']),
  g('Différentiel', 'Дифференциал / Редуктор', 'Differential', 'Դիֆերենցիալ', 'დიფერენციალი', ['pont arrière']),

  // --- Suspension & Steering ---
  g('Amortisseur', 'Амортизатор', 'Shock absorber', 'Մեղմիչ', 'ამორტიზატორი', ['амортизаторы', 'стойка', 'amortisseurs']),
  g('Amortisseur avant', 'Передний амортизатор', 'Front shock absorber', 'Առջևի մեղմիչ', 'წინა ამორტიზატორი'),
  g('Amortisseur arrière', 'Задний амортизатор', 'Rear shock absorber', 'Հետևի մեղմիչ', 'უკანა ამორტიზატორი'),
  g('Suspension', 'Подвеска', 'Suspension', 'Կախոց', 'სავალი ნაწილი', ['ходовая']),
  g('Ressort de suspension', 'Пружина подвески', 'Coil spring', 'Կախոցի զսպանակ', 'სავალი ნაწილის ზამბარა', ['пружина подвески']),
  g("Coupelle d'amortisseur", 'Опора амортизатора', 'Strut mount', 'Մեղմիչի հենարան', 'ამორტიზატორის საყრდენი', ['опора стойки']),
  g("Butée d'amortisseur", 'Отбойник амортизатора', 'Shock absorber bump stop', 'Մեղմիչի պաշտպանիչ', 'ამორტიზატორის დამცავი', ["soufflet d'amortisseur", 'пыльник амортизатора']),
  g('Triangle de suspension', 'Рычаг подвески', 'Control arm / Wishbone', 'Կախոցի լծակ', 'სავალი ნაწილის ბერკეტი', ['bras de suspension', 'рычаг подвески']),
  g('Rotule de suspension', 'Шаровая опора', 'Ball joint', 'Գնդաձև հենարան', 'ბურთულა საყრდენი', ['шаровая опора']),
  g('Silentbloc de triangle', 'Сайлентблок рычага', 'Control arm bushing', 'Լծակի սայլենտբլոկ', 'ბერკეტის საილენტბლოკი', ['сайлентблок']),
  g('Barre stabilisatrice', 'Стабилизатор поперечной устойчивости', 'Stabilizer / Sway bar', 'Կայունարար ձող', 'სტაბილიზატორის ძელი'),
  g('Biellette de barre stabilisatrice', 'Стойка стабилизатора', 'Stabilizer link', 'Կայունարարի կապ', 'სტაბილიზატორის სადგამი', ['стойка стабилизатора']),
  g('Silentbloc de barre stabilisatrice', 'Втулка стабилизатора', 'Stabilizer bar bushing', 'Կայունարարի վտուլկա', 'სტაბილიზატორის მილისი', ['втулка стабилизатора', 'silent bloc de barre stabilisatrice', 'silent-bloc de barre stabilisatrice']),
  g('Roulement de roue', 'Ступичный подшипник', 'Wheel bearing', 'Անվի առանցքակալ', 'ბორბლის საკისარი', ['подшипник', 'ступица']),
  g('Moyeu de roue', 'Ступица колеса', 'Wheel hub', 'Անվի կենտրոնական հանգույց', 'ბორბლის მორგვი', ['ступица']),
  g("Fusée d'essieu", 'Поворотный кулак', 'Steering knuckle', 'Պտտվող հանգույց', 'საჭის მუხლი', ['porte-fusée', 'поворотный кулак']),
  g('Berceau moteur', 'Подрамник двигателя', 'Engine subframe', 'Շարժիչի ենթաշրջանակ', 'ძრავის ქვეჩარჩო'),
  g('Train arrière', 'Задняя балка', 'Rear axle beam', 'Հետևի կամուրջ', 'უკანა ძელი'),
  g('Crémaillère de direction', 'Рулевая рейка', 'Steering rack', 'Ղեկային մեխանիզմ', 'საჭის რეიკა', ['рулевая рейка']),
  g('Soufflet de crémaillère', 'Пыльник рулевой рейки', 'Steering rack boot', 'Ղեկային մեխանիզմի փոշեկալ', 'საჭის რეიკის მტვერდამცავი'),
  g('Pompe de direction assistée', 'Насос ГУР', 'Power steering pump', 'Ղեկի ուժեղացուցիչի պոմպ', 'საჭის გამაძლიერებლის ტუმბო', ['насос гур']),
  g('Colonne de direction', 'Рулевая колонка', 'Steering column', 'Ղեկի սյուն', 'საჭის სვეტი'),
  g('Rotule de direction', 'Рулевой наконечник', 'Tie rod end', 'Ղեկային ծայրակալ', 'საჭის წვერი', ['рулевой наконечник']),
  g('Biellette de direction', 'Рулевая тяга', 'Tie rod / Steering link', 'Ղեկային ձգան', 'საჭის წევა', ['рулевая тяга']),
  g('Vérin de hayon', 'Газовый упор (амортизатор) багажника', 'Tailgate gas strut', 'Բեռնախցիկի գազային հենարան', 'საბარგულის გაზის ამორტიზატორი', ['vérin de coffre', 'vérin de capot']),

  // --- Exhaust ---
  g('Échappement / Catalyseur', 'Глушитель / Катализатор', 'Exhaust / Catalytic converter', 'Խլացուցիչ / Կատալիզատոր', 'მაყუჩი / კატალიზატორი', ['глушитель', 'выхлоп', 'echappement']),
  g("Pot d'échappement", 'Глушитель выхлопа', 'Exhaust muffler', 'Խլացուցիչ', 'მაყუჩი', ['silencieux', 'silencieux arrière']),
  g('Silencieux intermédiaire', 'Резонатор / средний глушитель', 'Center muffler / Resonator', 'Միջին խլացուցիչ', 'შუა მაყუჩი'),
  g('Catalyseur', 'Катализатор', 'Catalytic converter', 'Կատալիզատոր', 'კატალიზატორი'),
  g('Filtre à particules', 'Сажевый фильтр (FAP / DPF)', 'Diesel particulate filter (DPF)', 'Մրի ֆիլտր (FAP)', 'ჭვარტლის ფილტრი (DPF)', ['fap', 'dpf', 'сажевый фильтр']),
  g('Sonde NOx', 'Датчик NOx (оксидов азота)', 'NOx sensor', 'NOx տվիչ', 'NOx სენსორი'),
  g('Capteur de pression différentielle', 'Датчик дифференциального давления (сажевого фильтра)', 'Differential pressure sensor', 'Դիֆերենցիալ ճնշման տվիչ', 'დიფერენციალური წნევის სენსორი'),
  g("Tresse d'échappement", 'Гофра глушителя', 'Exhaust flex pipe', 'Խլացուցիչի գոֆրա', 'მაყუჩის გოფრა', ['гофра глушителя']),
  g("Collier d'échappement", 'Хомут глушителя', 'Exhaust clamp', 'Խլացուցիչի սեղմիչ', 'მაყუჩის სამაგრი', ["collier de serrage d'échappement", "collier de serrage d'echappement"]),
  g("Silentbloc d'échappement", 'Резинка / подвес глушителя', 'Exhaust hanger', 'Խլացուցիչի կախիչ', 'მაყუჩის საკიდი', ["silent-bloc d'échappement", "silent bloc d'échappement", "silent-bloc d'echappement"]),

  // --- Electrical, Lighting, Glass & Wipers ---
  g('Batterie', 'Аккумулятор', 'Battery', 'Մարտկոց', 'აკუმულატორი', ['акб', 'батарея']),
  g('Alternateur', 'Генератор', 'Alternator', 'Գեներատոր', 'გენერატორი'),
  g('Démarreur', 'Стартер', 'Starter motor', 'Ստարտեր', 'სტარტერი'),
  g("Contacteur d'allumage / Neiman", 'Замок зажигания', 'Ignition switch / lock', 'Այրման փական', 'ანთების საკეტი', ['neiman']),
  g('Commodo', 'Подрулевой переключатель', 'Steering column stalk switch', 'Ղեկի տակի անջատիչ', 'საჭის გადამრთველი'),
  g('Contacteur tournant', 'Подрулевой шлейф (улитка)', 'Clock spring', 'Ղեկի պտտվող ժապավեն', 'საჭის შლეიფი'),
  g('Capteur de stationnement', 'Парктроник (датчик парковки)', 'Parking sensor', 'Կայանման տվիչ', 'პარკინგის სენსორი', ['radar de recul']),
  g('Caméra de recul', 'Камера заднего вида', 'Rear view camera', 'Հետընթացի տեսախցիկ', 'უკანა ხედვის კამერა'),
  g('Klaxon', 'Звуковой сигнал (клаксон)', 'Horn', 'Ազդանշան', 'სიგნალი'),
  g('Calculateur moteur', 'ЭБУ двигателя', 'Engine control unit (ECU)', 'Շարժիչի կառավարման բլոկ', 'ძრავის მართვის ბლოკი', ['ecu']),
  g('Lève-vitre', 'Стеклоподъёмник', 'Window regulator', 'Ապակեբարձիչ', 'მინის ამწევი', ['moteur de lève-vitre', 'стеклоподъемник']),
  g('Serrure de porte', 'Замок двери', 'Door lock actuator', 'Դռան փական', 'კარის საკეტი'),
  g('Poignée de porte', 'Ручка двери', 'Door handle', 'Դռան բռնակ', 'კარის სახელური'),
  g('Phare / Optique', 'Фара', 'Headlight', 'Լուսարձակ', 'ფარი', ['фары', 'оптика', 'phares', 'headlights']),
  g('Feu arrière', 'Задний фонарь', 'Tail light', 'Հետևի լուսարձակ', 'უკანა ფარი'),
  g('Feu antibrouillard', 'Противотуманная фара', 'Fog light', 'Հակամառախուղային լուսարձակ', 'ნისლსაწინააღმდეგო ფარი', ['antibrouillard']),
  g('Clignotant', 'Поворотник', 'Turn signal / Indicator', 'Շրջադարձի ցուցիչ', 'მოხვევის მაჩვენებელი'),
  g('Ampoule', 'Лампа / Лампочка', 'Bulb', 'Լամպ', 'ნათურა'),
  g('Essuie-glaces', 'Дворники', 'Wiper blades', 'Ապակեմաքրիչներ', 'საწმენდები', ['щетки стеклоочистителя', "balai d'essuie-glace", 'wipers']),
  g("Moteur d'essuie-glace", 'Моторчик стеклоочистителя', 'Wiper motor', 'Ապակեմաքրիչի շարժիչ', 'საწმენდის ძრავი'),
  g('Pompe de lave-glace', 'Насос омывателя стекла', 'Washer fluid pump', 'Ապակեմաքրման պոմպ', 'მინასაწმენდის ტუმბო'),
  g('Pare-brise', 'Лобовое стекло', 'Windshield', 'Դիմապակի', 'საქარე მინა', ['лобовое', 'windscreen']),
  g('Lunette arrière', 'Заднее стекло', 'Rear window', 'Հետևի ապակի', 'უკანა მინა'),
  g('Vitre / Glace', 'Стекло', 'Window glass', 'Ապակի', 'მინა', ['стекло', 'window']),
  g('Rétroviseur', 'Зеркало', 'Side mirror', 'Հայելի', 'სარკე', ['боковое зеркало', 'glace de rétroviseur']),

  // --- Body & Interior ---
  g('Pare-chocs', 'Бампер', 'Bumper', 'Բամպեր', 'ბამպერი', ['передний бампер', 'задний бампер', 'pare-chocs avant', 'pare-chocs arrière']),
  g('Calandre', 'Решётка радиатора', 'Front grille', 'Ռադիատորի ցանց', 'რადიატორის ცხაურა'),
  g('Capot', 'Капот', 'Hood / Bonnet', 'Կապոտ', 'კაპოტი'),
  g('Aile', 'Крыло кузова', 'Fender / Wing', 'Թև', 'ფრთა', ['aile avant', 'aile arrière']),
  g('Porte', 'Дверь', 'Door', 'Դուռ', 'კარი', ['portière']),
  g('Hayon / Coffre', 'Крышка багажника / Пятая дверь', 'Tailgate / Trunk lid', 'Բեռնախցիկի դուռ', 'საბარგულის კარი'),
  g('Cache sous moteur', 'Защита картера / Двигателя', 'Engine undertray / Skid plate', 'Շարժիչի ստորին պաշտպանիչ', 'ძრავის ქვედა დამცავი', ['protection sous moteur']),
  g('Pare-boue / Passage de roue', 'Подкрылок / Локер', 'Wheel arch liner', 'Անվաթևի պաշտպանիչ', 'ფრთის ქვედა საფარი'),
  g('Attelage', 'Фаркоп', 'Tow bar / Hitch', 'Քարշակ', 'მისაბმელის მოწყობილობა'),
  g('Tapis de sol', 'Коврики салона', 'Floor mats', 'Հատակի գորգեր', 'სალონის ხალიჩები'),
  g('Ceinture de sécurité', 'Ремень безопасности', 'Seat belt', 'Անվտանգության գոտի', 'უსაფრთხოების ღვედი'),
  g('Airbag', 'Подушка безопасности (Airbag)', 'Airbag', 'Անվտանգության բարձիկ', 'უსაფრთხოების ბალიში'),
  g('Pommeau de levier de vitesses', 'Ручка КПП', 'Gear shift knob', 'Փոխանցման լծակի բռնակ', 'გადაცემათა ბერკეტის სახელური', ['pommeau de levier de vitesse']),

  // --- Additional Catalog Items (Fluids, Wipers, Engine, Timing, Cooling, Fuel, Exhaust, Suspension, Lighting, Clutch, Body) ---
  g('Eau distillée', 'Дистиллированная вода', 'Distilled water', 'Թորած ջուր', 'გამოხდილი წყალი'),
  g('Lave-glace', 'Омыватель стекла', 'Windshield washer fluid', 'Ապակելվացման հեղուկ', 'მინასაწმენდი სითხე'),
  g('Liquide d’échappement diesel', 'Жидкость AdBlue (мочевина)', 'Diesel exhaust fluid (DEF / AdBlue)', 'Դիզելային արտանետման հեղուկ (AdBlue)', 'დიზელის გამონაბოლქვის სითხე (AdBlue)', ["liquide d'echappement diesel"]),
  g('Essuie-glace', 'Щётка стеклоочистителя', 'Wiper blade', 'Ապակեմաքրիչ', 'მინასაწმენდი', ['essuie-glace avant']),
  g('Essuie-glace arrière', 'Задний стеклоочиститель', 'Rear wiper blade', 'Հետևի ապակեմաքրիչ', 'უკანა მინასაწმენდი'),
  g("Bras d'essuie-glace", 'Поводок стеклоочистителя', 'Wiper arm', 'Ապակեմաքրիչի լծակ', 'მინასაწმენდის ბერკეტი'),
  g("Lame d'essuie-glace", 'Резинка / лезвие стеклоочистителя', 'Wiper blade refill', 'Ապակեմաքրիչի ռետին', 'მინასაწმენდის პირი'),
  g("Tringlerie d'essuie-glace", 'Трапеция стеклоочистителя', 'Wiper linkage', 'Ապակեմաքրիչի մեխանիզմ', 'მინასაწმენდის მექანიზმი'),
  g('Réservoir lave-glace', 'Бачок омывателя стекла', 'Washer fluid reservoir', 'Ապակելվացման բաք', 'მინასაწმენდის ავზი', ['reservoir de lave-glace']),
  g('Gicleur de lave-glace', 'Форсунка омывателя стекла', 'Windshield washer nozzle', 'Ապակելվացման ծայրակ', 'მინასაწმენდის საქშენი'),
  g('Gicleur de lave-phare', 'Форсунка омывателя фар', 'Headlight washer nozzle', 'Լուսարձակի լվացման ծայրակ', 'ფარების სარეცხი საქშენი'),
  g('Pompe lave phare', 'Насос омывателя фар', 'Headlight washer pump', 'Լուսարձակի լվացման պոմպ', 'ფარების სარეცხი ტუმბო', ['pompe lave-phare', 'pompe de lave-phare']),
  g('Joint de bouchon vidange', 'Шайба / прокладка сливной пробки', 'Drain plug washer / gasket', 'Դատարկման խցանի միջադիր', 'სადრენაჟე საცობის შუასადები', ['joint de bouchon de vidange']),
  g('Pompe à huile', 'Масляный насос', 'Oil pump', 'Յուղի պոմպ', 'ზეთის ტუმბო'),
  g("Refroidisseur d'huile", 'Масляный радиатор / теплообменник', 'Oil cooler', 'Յուղի հովացուցիչ', 'ზეთის გამაგრილებელი'),
  g("Joint de refroidisseur d'huile", 'Прокладка масляного теплообменника', 'Oil cooler gasket', 'Յուղի հովացուցչի միջադիր', 'ზეთის გამაგრილებლის შუასადები'),
  g('Tuyau de graissage turbo', 'Трубка подачи масла турбины', 'Turbo oil feed pipe', 'Տուրբինի յուղման խողովակ', 'ტურბინის შეზეთვის მილი'),
  g("Sonde de température d'huile", 'Датчик температуры масла', 'Oil temperature sensor', 'Յուղի ջերմաստիճանի տվիչ', 'ზეთის ტემპერატურის სენსორი', ["sonde de temperature d'huile"]),
  g("Joint de pompe à huile", 'Прокладка масляного насоса', 'Oil pump gasket', 'Յուղի պոմպի միջադիր', 'ზეთის ტუმბოს შუასადები'),
  g('Joint de reniflard', 'Прокладка клапана КВКГ (сапуна)', 'Crankcase breather gasket', 'Կարտերային գազերի փականի միջադիր', 'საპუნის შუასადები'),
  g("Tuyau d'huile", 'Масляный шланг / трубка', 'Oil pipe / hose', 'Յուղի խողովակ', 'ზეთის მილი'),
  g('Galet tendeur de courroie de distribution', 'Натяжной ролик ремня ГРМ', 'Timing belt tensioner pulley', 'ԳՐՄ փոկի ձգիչ գլան', 'ძრავის ღვედის დამჭიმი როლიკი'),
  g('Tendeur de courroie de distribution', 'Натяжитель ремня ГРМ', 'Timing belt tensioner', 'ԳՐՄ փոկի ձգիչ', 'ძრავის ღვედის დამჭიმი'),
  g('Guide fixe de chaîne de distribution', 'Успокоитель цепи ГРМ', 'Timing chain guide rail', 'ԳՐՄ շղթայի ուղղորդիչ', 'ძრავის ჯაჭვის მიმმართველი'),
  g('Joint de carter de distribution', 'Прокладка крышки ГРМ', 'Timing cover gasket', 'ԳՐՄ կափարիչի միջադիր', 'ძრავის ღვედის ხუფის შუასადები'),
  g("Courroie d'alternateur", 'Ремень генератора', 'Alternator / Serpentine belt', 'Գեներատորի փոկ', 'გენერატორის ღვედი'),
  g("Poulie tendeur de courroie d'accessoire", 'Натяжной ролик приводного ремня', 'Accessory belt tensioner pulley', 'Օժանդակ փոկի ձգիչ փոկանիվ', 'ამძრავი ღვედის დამჭიმი შკივი'),
  g('Courroie trapézoïdale', 'Клиновой ремень', 'V-belt', 'Սեպաձև փոկ', 'სოლისებრი ღვედი'),
  g("Galet tendeur de courroie d'accessoire", 'Ролик-натяжитель ремня генератора', 'Accessory belt tensioner roller', 'Օժանդակ փոկի ձգիչ գլան', 'ამძრავი ღვედის დამჭიმი როლიკი'),
  g('Vis de poulie de vilebrequin', 'Болт шкива коленвала', 'Crankshaft pulley bolt', 'Ծնկաձև լիսեռի փոկանիվի հեղույս', 'მუხლა ლილვის შკივის ჭანჭიკი'),
  g("Bouchon d'huile moteur", 'Крышка маслозаливной горловины', 'Engine oil filler cap', 'Շարժիչի յուղի խցան', 'ძრავის ზეთის ხუფი'),
  g('Joint de queue de soupape', 'Маслосъёмный колпачок клапана', 'Valve stem oil seal', 'Փականի սալնիկ', 'სარქველის ზეთამრთმევი ხუფი'),
  g("Soupape d'échappement", 'Выпускной клапан', 'Exhaust valve', 'Արտանետման փական', 'გამშვები სარქველი'),
  g('Arbre à came', 'Распределительный вал (распредвал)', 'Camshaft', 'Բաշխիչ լիսեռ', 'გამანაწილებელი ლილვი'),
  g("Soupape d'admission", 'Впускной клапан', 'Intake valve', 'Ներծծման փական', 'შემშვები სარქველი'),
  g("Joint d'arbre", 'Сальник вала', 'Shaft oil seal', 'Լիսեռի սալնիկ', 'ლილვის ჩობალი'),
  g('Cache-culbuteur', 'Клапанная крышка', 'Valve cover', 'Փականների կափարիչ', 'სარქველების სახურავი', ['cache-culbuteurs']),
  g('Joint de vanne EGR', 'Прокладка клапана EGR', 'EGR valve gasket', 'EGR փականի միջադիր', 'EGR სარქველის შუასადები', ['joint de vanne egr']),
  g('Carter de protection sous moteur', 'Защита картера двигателя', 'Engine undertray / Skid plate', 'Շարժիչի ստորին պաշտպանիչ', 'ძრავის ქვედა დამცავი'),
  g('Vis de volant moteur', 'Болты маховика', 'Flywheel bolts', 'Թափանիվի հեղույսներ', 'მქნევარას ჭანჭიკები'),
  g("Joint collecteur d'admission", 'Прокладка впускного коллектора', 'Intake manifold gasket', 'Ներծծման կոլեկտորի միջադիր', 'შემშვები კოლექტორის შუასადები', ["joint de collecteur d'admission"]),
  g("Joints de collecteur d'échappement", 'Прокладка выпускного коллектора', 'Exhaust manifold gasket', 'Արտանետման կոլեկտորի միջադիր', 'გამშვები კოლექტორის შუასადები', ["joints de collecteur d'echappement", "joint de collecteur d'echappement"]),
  g('Sonde de température de liquide de refroidissement', 'Датчик температуры ОЖ', 'Coolant temperature sensor', 'Հովացման հեղուկի ջերմաստիճանի տվիչ', 'ანტიფრიზის ტემპერატურის სენსორი'),
  g('Bouchon liquide de refroidissement', 'Крышка бачка ОЖ', 'Coolant cap', 'Հովացման հեղուկի կափարիչ', 'ანტიფრიზის ხუფი'),
  g('Joint de liquide de refroidissement', 'Прокладка системы охлаждения', 'Cooling system gasket', 'Հովացման համակարգի միջադիր', 'გაგრილების სისტემის შუასადები'),
  g('Bride de liquide de refroidissement', 'Фланец системы охлаждения', 'Coolant flange', 'Հովացման համակարգի ֆլանեց', 'გაგრილების სისტემის ფლანეცი'),
  g('Joint de calorstat', 'Прокладка термостата', 'Thermostat gasket', 'Թերմոստատի միջադիր', 'თერմოსტატის შუასადები'),
  g('Bouchon de radiateur', 'Крышка радиатора', 'Radiator cap', 'Ռադիատորի կափարիչ', 'რადიატორის ხუფი'),
  g('Joint pompe à eau', 'Прокладка водяного насоса (помпы)', 'Water pump gasket', 'Ջրի պոմպի միջադիր', 'წყლის ტუმბოს შუასადები', ['joint de pompe a eau']),
  g('Pompe à eau additionnelle', 'Дополнительная электрическая помпа', 'Auxiliary water pump', 'Լրացուցիչ ջրի պոմպ', 'დამატებითი წყლის ტუმბო'),
  g('Faisceau moteur', 'Жгут проводов двигателя', 'Engine wiring harness', 'Շարժիչի էլեկտրական լարեր', 'ძრავის სადენების კონა'),
  g("Module d'allumage", 'Модуль / коммутатор зажигания', 'Ignition control module', 'Այրման մոդուլ', 'ანთების მოდული'),
  g('Joint de turbo', 'Прокладка турбины', 'Turbocharger gasket', 'Տուրբինի միջադիր', 'ტურბინის შუასადები'),
  g('Électrovanne de turbo', 'Электромагнитный клапан турбины (актуатор)', 'Turbo boost solenoid valve', 'Տուրբինի էլեկտրամագնիսական փական', 'ტურბინის ელექტრომაგნიტური სარქველი'),
  g("Capteur de pression d'admission", 'Датчик давления во впуске (MAP)', 'Intake manifold pressure sensor', 'Ներծծման ճնշման տվիչ', 'შეშვების წნევის სენსორი'),
  g("Capteur température d'air admission", 'Датчик температуры впускного воздуха', 'Intake air temperature sensor', 'Ներծծվող օդի ջերմաստիճանի տվիչ', 'შემშვები ჰაერის ტემპერატურის სენსორი', ["capteur de temperature d'air d'admission"]),
  g("Câble d'accélérateur", 'Трос газа (акселератора)', 'Throttle / Accelerator cable', 'Գազի մալուխ', 'გაზის ტროსი'),
  g("Capteur de position de pédale d'accélérateur", 'Датчик положения педали газа', 'Accelerator pedal position sensor', 'Գազի ոտնակի դիրքի տվիչ', 'გაზის პედლის პოზიციის სენსორი'),
  g("Durite d'admission d'air", 'Патрубок воздушного фильтра / впуска', 'Air intake hose', 'Օդի ներծծման խողովակ', 'ჰაერის შეშვების შლანგი'),
  g('Joint injecteur', 'Уплотнительная шайба форсунки', 'Fuel injector seal', 'Ներարկիչի միջադիր', 'ინჟექტორის შუასადები'),
  g('Pompe à injection', 'Топливный насос высокого давления (ТНВД)', 'Fuel injection pump', 'Վառելիքի բարձր ճնշման պոմպ', 'საწვავის მაღალი წნევის ტუმბო'),
  g('Régulateur de pression du carburant', 'Регулятор давления топлива', 'Fuel pressure regulator', 'Վառելիքի ճնշման կարգավորիչ', 'საწვავის წნევის რეგულატორი'),
  g('Capteur pression de carburant', 'Датчик давления топлива', 'Fuel rail pressure sensor', 'Վառելիքի ճնշման տվիչ', 'საწვავის წნევის სენსორი', ['capteur de pression de carburant']),
  g('Tuyau de carburant', 'Топливная трубка / шланг', 'Fuel line / hose', 'Վառելիքի խողովակ', 'საწვავის მილი'),
  g('Pompe à carburant dans le réservoir', 'Топливный модуль в баке', 'In-tank fuel pump', 'Բաքի վառելիքի պոմպ', 'ავზის საწვავის ტუმბო'),
  g('Bouchon de réservoir de carburant', 'Крышка топливного бака', 'Fuel tank cap', 'Վառելիքի բաքի կափարիչ', 'საწვავის ავზის ხუფი'),
  g('Sonde lambda (NOx)', 'Лямбда-зонд / датчик NOx', 'Lambda / NOx oxygen sensor', 'Լյամբդա / NOx տվիչ', 'ლამბდა / NOx სენსორი'),
  g("Tuyau d'échappement", 'Выхлопная труба', 'Exhaust pipe', 'Արտանետման խողովակ', 'გამონაბოლქვის მილი'),
  g("Joint d'étanchéité tuyau d'échappement", 'Уплотнительное кольцо выхлопной трубы', 'Exhaust pipe gasket / ring', 'Արտանետման խողովակի միջադիր', 'გამონაბოლქვის მილის შუასადები', ["joint d'etancheite tuyau d'echappement"]),
  g('Filtre à particules (FAP)', 'Сажевый фильтр (FAP / DPF)', 'Diesel particulate filter (DPF)', 'Մրի ֆիլտր (FAP)', 'ჭვარტლის ფილტრი (DPF)'),
  g("Capteur de pression des gaz d'échappement", 'Датчик давления выхлопных газов', 'Exhaust gas pressure sensor', 'Արտանետվող գազերի ճնշման տվիչ', 'გამონაბოლქვი აირების წნევის სენსორი', ["capteur de pression des gaz d'echappement"]),
  g("Capteur de température des gaz d'échappement", 'Датчик температуры выхлопных газов', 'Exhaust gas temperature sensor (EGT)', 'Արտանետվող գազերի ջերմաստիճանի տվիչ', 'გამონაბოლქვი აირების ტემპერატურის სენსორი', ["capteur de temperature des gaz d'echappement"]),
  g('Écrou de roue', 'Колёсная гайка / болт', 'Wheel lug nut', 'Անիվի պտուտակ / գայկա', 'ბორბლის ქანჩი'),
  g('Bras de suspension', 'Рычаг подвески', 'Suspension control arm', 'Կախոցի լծակ', 'სავალი ნაწილის ბერკეტი'),
  g('Silent bloc de triangle', 'Сайлентблок рычага подвески', 'Control arm bushing', 'Լծակի սայլենտբլոկ', 'ბერკეტის საილენტბლოკი'),
  g('Rotule axiale', 'Осевой шарнир рулевой тяги', 'Axial inner tie rod', 'Ղեկային ձգանի առանցքային հոդակապ', 'საჭის წევის ღერძული სახსარი'),
  g('Soufflet de direction', 'Пыльник рулевой рейки', 'Steering rack boot', 'Ղեկային մեխանիզմի փոշեկալ', 'საჭის რეიკის მტვერდამცავი'),
  g('Barre de direction', 'Рулевая тяга / трапеция', 'Steering tie rod / drag link', 'Ղեկային ձող', 'საჭის ძელი'),
  g('Antivols de roue', 'Секретки (секретные болты) колёс', 'Wheel lock bolts / nuts', 'Անիվի հակաառևանգման հեղույսներ', 'ბორბლის საიდუმლო ჭანჭიკები'),
  g('Élargisseur de voie', 'Колёсные проставки', 'Wheel spacers', 'Անիվի լայնացուցիչներ', 'ბორბლის გამაფართოებელი'),
  g('Support de boite de vitesse', 'Опора / подушка КПП', 'Gearbox mount', 'Փոխանցման տուփի հենարան', 'კოლოფის საყრდენი', ['support de boîte de vitesse']),
  g("Silent bloc d'essieu", 'Сайлентблок задней балки / оси', 'Axle beam bushing', 'Կամրջի սայլենտբլոկ', 'ღერძის საილენტბლოკი'),
  g("Ressort d'amortisseur", 'Пружина подвески / амортизатора', 'Suspension coil spring', 'Մեղմիչի զսպանակ', 'ამორტიზატორის ზამბარა'),
  g('Support amortisseur', 'Опора амортизатора', 'Shock absorber mount', 'Մեղմիչի հենարան', 'ამორტიზატორის საყრდენი'),
  g('Réservoir de liquide de direction assistée', 'Бачок жидкости ГУР', 'Power steering fluid reservoir', 'Ղեկի ուժեղացուցիչի բաք', 'საჭის გამაძლიერებლის ავზი'),
  g('Joint homocinétique', 'ШРУС (граната)', 'CV joint (Constant velocity joint)', 'Կարդանային հոդակապ (ՇՌՈՒՍ)', 'ყუმბარა (CV სახსარი)'),
  g('Ampoule pour feu de croisement', 'Лампа ближнего света', 'Low beam headlight bulb', 'Մոտակա լույսի լամպ', 'ახლო განათების ნათურა'),
  g('Ampoule feu de route', 'Лампа дальнего света', 'High beam headlight bulb', 'Հեռակա լույսի լամպ', 'შორი განათების ნათურა'),
  g('Ampoule antibrouillard', 'Лампа противотуманной фары', 'Fog light bulb', 'Հակամառախուղային լամպ', 'ნისლსაწინააღმდეგო ფარის ნათურა'),
  g('Ampoule de clignotant', 'Лампа поворотника', 'Turn signal bulb', 'Շրջադարձի ցուցչի լամպ', 'მოხვევის მაჩვენებლის ნათურა'),
  g('Ampoule de feu arrière', 'Лампа заднего фонаря', 'Tail light bulb', 'Հետևի լուսարձակի լամպ', 'უკანა ფარის ნათურა'),
  g('Ampoule feu éclaireur de plaque', 'Лампа подсветки номера', 'License plate light bulb', 'Համարանիշի լուսավորման լամպ', 'სანომრე ნიშნის განათების ნათურა', ['ampoule feu eclaireur de plaque']),
  g('Ampoule de feu stop', 'Лампа стоп-сигнала', 'Brake light bulb', 'Արգելակման լույսի լամպ', 'სტოპ-სიგნალის ნათურა'),
  g('Phare avant', 'Передняя фара', 'Front headlight', 'Առջևի լուսարձակ', 'წინა ფარი'),
  g('Phare avant LED', 'Светодиодная (LED) передняя фара', 'LED front headlight', 'LED առջևի լուսարձակ', 'LED წინა ფარი'),
  g('Feux arrière LED', 'Светодиодные (LED) задние фонари', 'LED tail lights', 'LED հետևի լուսարձակներ', 'LED უკანა ფარები'),
  g('Phare xénon', 'Ксеноновая фара', 'Xenon headlight', 'Քսենոնային լուսարձակ', 'ქსენონის ფარი'),
  g("Éclairage de plaque d'immatriculation", 'Плафон подсветки номерного знака', 'License plate light', 'Համարանիշի լուսավորում', 'სანომრე ნიშნის განათება'),
  g('Contacteur de feu de recul', 'Датчик / выключатель заднего хода', 'Reverse light switch', 'Հետընթացի լույսի անջատիչ', 'უკუსვლის განათების გადამრთველი'),
  g('Commodo de phare', 'Подрулевой переключатель света', 'Headlight stalk switch', 'Լուսարձակի անջատիչ', 'ფარების გადამრთველი'),
  g('3e feu de stop', 'Дополнительный (3-й) стоп-сигнал', 'Third brake light', '3-րդ արգելակման լույս', 'მესამე სტოპ-სიგნალი'),
  g('Éclairage intérieur', 'Салонное освещение (плафон)', 'Interior cabin light', 'Սրահի լուսավորություն', 'სალონის განათება'),
  g('Bouton warning', 'Кнопка аварийной сигнализации', 'Hazard warning switch', 'Վթարային լույսերի կոճակ', 'ავარიული სიგნალიზაციის ღილაკი'),
  g('Feu diurne', 'Дневной ходовой огонь (ДХО)', 'Daytime running light (DRL)', 'Ցերեկային լույս', 'დღის სავალი განათება'),
  g('Bouton de lève-vitre', 'Кнопка стеклоподъёмника', 'Window switch', 'Ապակեբարձիչի կոճակ', 'მინის ამწევის ღილაკი'),
  g('Radar de recul', 'Парктроник (датчик парковки)', 'Parking sensor', 'Կայանման տվիչ', 'პარკინგის სენსორი'),
  g('Capteur de pression pneu (TPMS)', 'Датчик давления в шинах (TPMS)', 'TPMS tire pressure sensor', 'Անվադողերի ճնշման տվիչ (TPMS)', 'საბურავის წნევის სენსორი (TPMS)'),
  g('Fermeture centralisée', 'Центральный замок', 'Central locking system', 'Կենտրոնական փական', 'ცენტრალური საკეტი'),
  g('Pressostat de clim', 'Датчик давления кондиционера', 'AC pressure switch', 'Օդորակիչի ճնշման տվիչ', 'კონდიციონერის წნევის სენსორი'),
  g('Sonde de température extérieure', 'Датчик наружной температуры', 'Ambient outside temperature sensor', 'Արտաքին ջերմաստիճանի տվիչ', 'გარე ტემპერატურის სენსორი'),
  g('Sonde de température habitacle', 'Датчик температуры в салоне', 'Cabin temperature sensor', 'Սրահի ջերմաստիճանի տվիչ', 'სალონის ტემპერატურის სენსორი'),
  g('Capteur de vitesse', 'Датчик скорости', 'Vehicle speed sensor', 'Արագության տվիչ', 'სიჩქარის სენსორი'),
  g('Fusible', 'Предохранитель', 'Fuse', 'Ապահովիչ', 'დამცველი'),
  g('Relais multifonction', 'Многофункциональное реле', 'Multifunction relay', 'Բազմաֆունկցիոնալ ռելե', 'მრავალფუნქციური რელე'),
  g('Condenseur de clim', 'Радиатор (конденсор) кондиционера', 'AC condenser', 'Օդորակիչի կոնդենսատոր', 'კონდიციონერის კონდენსატორი'),
  g('Évaporateur de clim', 'Испаритель кондиционера', 'AC evaporator', 'Օդորակիչի գոլորշիացուցիչ', 'კონდიციონერის ამაორთქლებელი'),
  g("Pulseur d'air", 'Вентилятор печки салона', 'Cabin blower motor', 'Սրահի օդափոխիչ', 'სალონის ვენტილატორი'),
  g('Tuyau de clim', 'Трубка / шланг кондиционера', 'AC pipe / hose', 'Օդորակիչի խողովակ', 'კონდიციონერის მილი'),
  g("Butée d'embrayage hydraulique", 'Гидравлический выжимной подшипник', 'Hydraulic clutch slave cylinder / bearing', 'Հիդրավլիկ սեղմակի առանցքակալ', 'ჰიդრავლიკური გადაბმულობის საკისარი'),
  g("Capteur d'embrayage", 'Датчик педали сцепления', 'Clutch pedal switch / sensor', 'Սեղմակի տվիչ', 'გადაბმულობის სენსორი'),
  g('Joint spi de boîte de vitesse manuel', 'Сальник механической КПП', 'Manual gearbox oil seal', 'Մեխանիկական փոխանցման տուփի սալնիկ', 'მექანიკური კოლოფის ჩობალი'),
  g("Miroir de rétroviseur", 'Зеркальный элемент бокового зеркала', 'Side mirror glass', 'Հայելու ապակի', 'გვერდითი სარკის მინა'),
  g('Coque de rétroviseur', 'Корпус / крышка бокового зеркала', 'Side mirror cover / cap', 'Հայելու կափարիչ', 'გვერდითი სარკის ხუფი'),
  g('Rétroviseur intérieur', 'Салонное зеркало заднего вида', 'Interior rearview mirror', 'Սրահի հայելի', 'სალონის უკანა ხედვის სარკე'),
  g('Vérin de coffre', 'Газовый упор багажника', 'Tailgate gas strut', 'Բեռնախցիկի գազային հենարան', 'საბარგულის გაზის ამორტიზატორი'),
  g('Pare-boue', 'Подкрылок / локер', 'Wheel arch liner / Mudguard', 'Անվաթևի պաշտպանիչ', 'ფრთის ქვედა საფარი'),
  g('Pare-choc', 'Бампер', 'Bumper', 'Բամպեր', 'ბამպერი'),
  g('Barillet de porte', 'Личинка дверного замка', 'Door lock cylinder', 'Դռան փականի գլան', 'კარის საკეტის ცილინდრი'),
  g('Joint de porte', 'Уплотнитель двери', 'Door weatherstrip seal', 'Դռան միջադիր', 'კარის შემამჭიდროებელი'),
  g('Joint de pare brise', 'Уплотнитель / молдинг лобового стекла', 'Windshield seal / molding', 'Դիմապակու միջադիր', 'საქარე მინის შემამჭიდროებელი', ['joint de pare-brise']),
  g('Serrure de hayon', 'Замок крышки багажника', 'Tailgate lock latch', 'Բեռնախցիկի փական', 'საბარგულის საკეტი'),
];

interface PrefixRule {
  pattern: RegExp;
  frPrefix: string;
  ruPrefix: string;
  enPrefix: string;
  hyPrefix: string;
  kaPrefix: string;
}

const COMPOUND_PREFIX_RULES: PrefixRule[] = [
  { pattern: /^protection\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Protection de', ruPrefix: 'Защита:', enPrefix: 'Shield:', hyPrefix: 'Պաշտպանիչ՝', kaPrefix: 'დამცავი:' },
  { pattern: /^support\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Support de', ruPrefix: 'Опора / кронштейн:', enPrefix: 'Bracket / mount:', hyPrefix: 'Հենարան՝', kaPrefix: 'საყრდენი:' },
  { pattern: /^piston\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Piston de', ruPrefix: 'Поршень:', enPrefix: 'Piston:', hyPrefix: 'Մխոց՝', kaPrefix: 'დგუში:' },
  { pattern: /^c[aâ]ble\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Câble de', ruPrefix: 'Трос:', enPrefix: 'Cable:', hyPrefix: 'Մալուխ՝', kaPrefix: 'ტროსი:' },
  { pattern: /^m[aâ]choires?\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Mâchoires de', ruPrefix: 'Колодки:', enPrefix: 'Shoes:', hyPrefix: 'Կոճղակներ՝', kaPrefix: 'ხუნდები:' },
  { pattern: /^flexible\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Flexible de', ruPrefix: 'Шланг:', enPrefix: 'Flex hose:', hyPrefix: 'Ճկուն խողովակ՝', kaPrefix: 'შლანგი:' },
  { pattern: /^tuyau\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Tuyau de', ruPrefix: 'Трубка:', enPrefix: 'Pipe:', hyPrefix: 'Խողովակ՝', kaPrefix: 'მილი:' },
  { pattern: /^durite\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Durite de', ruPrefix: 'Патрубок:', enPrefix: 'Hose:', hyPrefix: 'Խողովակ՝', kaPrefix: 'შლანგი:' },
  { pattern: /^r[eé]servoir\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Réservoir de', ruPrefix: 'Бачок:', enPrefix: 'Reservoir:', hyPrefix: 'Բաք՝', kaPrefix: 'ავზი:' },
  { pattern: /^capteur\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Capteur de', ruPrefix: 'Датчик:', enPrefix: 'Sensor:', hyPrefix: 'Տվիչ՝', kaPrefix: 'სენსორი:' },
  { pattern: /^sonde\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Sonde de', ruPrefix: 'Датчик:', enPrefix: 'Sensor:', hyPrefix: 'Տվիչ՝', kaPrefix: 'სენსორი:' },
  { pattern: /^contacteur\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Contacteur de', ruPrefix: 'Выключатель / датчик:', enPrefix: 'Switch:', hyPrefix: 'Անջատիչ՝', kaPrefix: 'გადამრთველი:' },
  { pattern: /^pompe\s+(?:[aà]\s+|de\s+|du\s+|des\s+|d')/i, frPrefix: 'Pompe de', ruPrefix: 'Насос:', enPrefix: 'Pump:', hyPrefix: 'Պոմպ՝', kaPrefix: 'ტუმბო:' },
  { pattern: /^r[eé]partiteur\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Répartiteur de', ruPrefix: 'Регулятор / распределитель:', enPrefix: 'Distributor:', hyPrefix: 'Բաշխիչ՝', kaPrefix: 'გამანაწილებელი:' },
  { pattern: /^filtre\s+(?:[aà]\s+|de\s+|du\s+|des\s+|d')/i, frPrefix: 'Filtre', ruPrefix: 'Фильтр:', enPrefix: 'Filter:', hyPrefix: 'Ֆիլտր՝', kaPrefix: 'ფილტრი:' },
  { pattern: /^huile\s+(?:pour\s+|de\s+|du\s+|des\s+|d')?/i, frPrefix: 'Huile', ruPrefix: 'Масло:', enPrefix: 'Oil:', hyPrefix: 'Յուղ՝', kaPrefix: 'ზეთი:' },
  { pattern: /^liquide\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Liquide de', ruPrefix: 'Жидкость:', enPrefix: 'Fluid:', hyPrefix: 'Հեղուկ՝', kaPrefix: 'სითხე:' },
  { pattern: /^joint\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Joint de', ruPrefix: 'Прокладка / сальник:', enPrefix: 'Gasket / seal:', hyPrefix: 'Միջադիր՝', kaPrefix: 'შუასადები:' },
  { pattern: /^bouchon\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Bouchon de', ruPrefix: 'Крышка / пробка:', enPrefix: 'Cap / plug:', hyPrefix: 'Կափարիչ՝', kaPrefix: 'ხუფი:' },
  { pattern: /^kit\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Kit de', ruPrefix: 'Комплект:', enPrefix: 'Kit:', hyPrefix: 'Հավաքածու՝', kaPrefix: 'კომპლექტი:' },
  { pattern: /^soufflet\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Soufflet de', ruPrefix: 'Пыльник:', enPrefix: 'Boot:', hyPrefix: 'Փոշեկալ՝', kaPrefix: 'მტვერდამცავი:' },
  { pattern: /^rotule\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Rotule de', ruPrefix: 'Шаровая / наконечник:', enPrefix: 'Joint:', hyPrefix: 'Հոդակապ՝', kaPrefix: 'სახსარი:' },
  { pattern: /^biellette\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Biellette de', ruPrefix: 'Тяга / стойка:', enPrefix: 'Link rod:', hyPrefix: 'Ձգան՝', kaPrefix: 'წევა:' },
  { pattern: /^silentbloc\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Silentbloc de', ruPrefix: 'Сайлентблок:', enPrefix: 'Bushing:', hyPrefix: 'Սայլենտբլոկ՝', kaPrefix: 'საილენტბლოკი:' },
  { pattern: /^roulement\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Roulement de', ruPrefix: 'Подшипник:', enPrefix: 'Bearing:', hyPrefix: 'Առանցքակալ՝', kaPrefix: 'საკისარი:' },
  { pattern: /^poulie\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Poulie de', ruPrefix: 'Шкив:', enPrefix: 'Pulley:', hyPrefix: 'Փոկանիվ՝', kaPrefix: 'შკივი:' },
  { pattern: /^courroie\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Courroie de', ruPrefix: 'Ремень:', enPrefix: 'Belt:', hyPrefix: 'Փոկ՝', kaPrefix: 'ღვედი:' },
  { pattern: /^galet\s+(?:de\s+|du\s+|des\s+|d')?/i, frPrefix: 'Galet', ruPrefix: 'Ролик:', enPrefix: 'Pulley:', hyPrefix: 'Գլան՝', kaPrefix: 'როლიკი:' },
  { pattern: /^moteur\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Moteur de', ruPrefix: 'Моторчик / привод:', enPrefix: 'Motor:', hyPrefix: 'Շարժիչ՝', kaPrefix: 'ძრავი:' },
  { pattern: /^v[eé]rin\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Vérin de', ruPrefix: 'Газовый упор:', enPrefix: 'Gas strut:', hyPrefix: 'Հենարան՝', kaPrefix: 'ამორტიზატორი:' },
  { pattern: /^serrure\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Serrure de', ruPrefix: 'Замок:', enPrefix: 'Lock:', hyPrefix: 'Փական՝', kaPrefix: 'საკეტი:' },
  { pattern: /^poign[eé]e\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Poignée de', ruPrefix: 'Ручка:', enPrefix: 'Handle:', hyPrefix: 'Բռնակ՝', kaPrefix: 'სახელური:' },
  { pattern: /^feu\s+(?:de\s+|du\s+|des\s+|d')?/i, frPrefix: 'Feu', ruPrefix: 'Фонарь:', enPrefix: 'Light:', hyPrefix: 'Լուսարձակ՝', kaPrefix: 'ფარი:' },
  { pattern: /^ampoule\s+(?:de\s+|du\s+|des\s+|d')/i, frPrefix: 'Ampoule de', ruPrefix: 'Лампа:', enPrefix: 'Bulb:', hyPrefix: 'Լամպ՝', kaPrefix: 'ნათურა:' },
];

const SINGLE_WORD_LEXICON: GlossaryEntry[] = [
  g('Frein', 'Тормоз', 'Brake', 'Արգելակ', 'მუხრუჭი', ['freins']),
  g('Roue', 'Колесо', 'Wheel', 'Անիվ', 'ბორბალი', ['roues']),
  g('Avant', 'Передний', 'Front', 'Առջևի', 'წინა'),
  g('Arrière', 'Задний', 'Rear', 'Հետևի', 'უკანა', ['arriere']),
  g('Gauche', 'Левый', 'Left', 'Ձախ', 'მარცხენა'),
  g('Droite', 'Правый', 'Right', 'Աջ', 'მარჯვენა', ['droit']),
  g('Supérieur', 'Верхний', 'Upper', 'Վերին', 'ზედა', ['superieur', 'superieure']),
  g('Inférieur', 'Нижний', 'Lower', 'Ստորին', 'քვედა', ['inferieur', 'inferieure']),
  g('Automatique', 'Автоматический', 'Automatic', 'Ավտոմատ', 'ავტომატური', ['bva']),
  g('Hydraulique', 'Гидравлический', 'Hydraulic', 'Հիդրավլիկ', 'ჰიდრավლიკური'),
  g('Électrique', 'Электрический', 'Electric', 'Էլեկտրական', 'ელექტრო', ['electrique']),
  g('Direction', 'Рулевое управление', 'Steering', 'Ղեկային կառավարում', 'საჭის მართვა'),
  g('Assistée', 'С усилителем', 'Power-assisted', 'Ուժեղացուցիչով', 'გამაძლიერებლით', ['assistee']),
  g('Vitesse', 'Передачи / КПП', 'Gear / Speed', 'Փոխանցում', 'სიჩქარე', ['vitesses']),
  g('Vide', 'Вакуум', 'Vacuum', 'Վակուում', 'ვაკუუმი'),
  g('Dépression', 'Разрежение / Вакуум', 'Vacuum', 'Վակուում', 'ვაკუუმი', ['depression']),
  g('Air', 'Воздух', 'Air', 'Օդ', 'ჰაერი'),
  g('Eau', 'Вода', 'Water', 'Ջուր', 'წყალი'),
  g('Huile', 'Масло', 'Oil', 'Յուղ', 'ზეთი'),
  g('Carburant', 'Топливо', 'Fuel', 'Վառելիք', 'საწვავი'),
  g('Habitacle', 'Салон', 'Cabin', 'Սրահ', 'სალონი'),
  g('Stop', 'Стоп-сигнал', 'Brake light', 'Կանգի լույս', 'სტოპ-სიგნალი'),
  g('Main', 'Ручной', 'Hand', 'Ձեռքի', 'ხელის'),
  g('Cylindre', 'Цилиндр', 'Cylinder', 'Գլան', 'ცილინდრი'),
  g('Disque', 'Диск', 'Disc', 'Սկավառակ', 'დისკი', ['disques']),
  g('Plaquette', 'Колодка', 'Pad', 'Կոճղակ', 'ხუნდი', ['plaquettes']),
  g('Étrier', 'Суппорт', 'Caliper', 'Սուպորտ', 'სუპორტი', ['etrier']),
  g('Tambour', 'Барабан', 'Drum', 'Թմբուկ', 'დოლურა'),
  g('Piston', 'Поршень', 'Piston', 'Մխոց', 'დგუში'),
  g('Câble', 'Трос', 'Cable', 'Մալուխ', 'ტროსი', ['cable']),
  g('Flexible', 'Шланг', 'Flex hose', 'Ճկուն խողովակ', 'შლანგი'),
  g('Tuyau', 'Трубка', 'Pipe', 'Խողովակ', 'მილი'),
  g('Durite', 'Патрубок', 'Hose', 'Խողովակ', 'შლანგი', ['durites']),
  g('Réservoir', 'Бачок', 'Reservoir', 'Բաք', 'ავზი', ['reservoir']),
  g('Capteur', 'Датчик', 'Sensor', 'Տվիչ', 'სენსორი', ['capteurs']),
  g('Bloc', 'Блок', 'Unit / Block', 'Բլոկ', 'ბლოკი'),
  g('Contacteur', 'Выключатель / Датчик', 'Switch', 'Անջատիչ', 'გადამრთველი'),
  g('Pompe', 'Насос', 'Pump', 'Պոմպ', 'ტუმბო'),
  g('Joint', 'Прокладка / Сальник', 'Gasket / Seal', 'Միջադիր', 'შუასადები', ['joints']),
  g('Support', 'Опора / Кронштейн', 'Mount / Bracket', 'Հենարան', 'საყრდენი'),
  g('Boîte', 'Коробка', 'Box / Gearbox', 'Տուփ', 'კოლოფი', ['boite']),
  g('Refroidissement', 'Охлаждение', 'Cooling', 'Հովացում', 'გაგრილება'),
  g('Chauffage', 'Отопление', 'Heating', 'Ջեռուցում', 'გათბობა'),
  g('Climatisation', 'Кондиционер', 'Air conditioning', 'Օդորակիչ', 'კონდიციონერი'),
  g('Échappement', 'Выхлоп', 'Exhaust', 'Արտանետում', 'გამონაბოლქვი', ['echappement']),
  g('Admission', 'Впуск', 'Intake', 'Ներծծում', 'შეშვება'),
  g('Allumage', 'Зажигание', 'Ignition', 'Այրում', 'ანთება'),
  g('Préchauffage', 'Накаливание / Предпусковой подогрев', 'Glow / Preheating', 'Նախատաքացում', 'გახურება', ['prechauffage']),
  g('Carrosserie', 'Кузов', 'Body', 'Թափք', 'ძარა'),
  g('Porte', 'Дверь', 'Door', 'Դուռ', 'კარი', ['portes']),
  g('Coffres', 'Багажник', 'Trunk', 'Բեռնախցիկ', 'საბარგული', ['coffre']),
  g('Essuie-glace', 'Стеклоочиститель', 'Wiper', 'Ապակեմաքրիչ', 'საწმენდი', ['essuie-glaces']),
  g('Lave-glace', 'Омыватель', 'Washer', 'Ապակելվացիչ', 'მინასაწმენდი'),
];

const ALL_LOOKUP_ENTRIES: GlossaryEntry[] = [...AUTOMOTIVE_GLOSSARY, ...SINGLE_WORD_LEXICON];

function normalizeLookupKey(fragment: string): string {
  return foldDiacritics(fragment)
    .replace(/\b(?:d|l)'/g, '')
    .replace(/[^a-z0-9\u0400-\u04ff\u0530-\u058f\u10a0-\u10ff\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXACT_LOOKUP_MAP = new Map<string, GlossaryEntry>();
const SINGLE_WORD_STEM5_MAP = new Map<string, GlossaryEntry>();
const SINGLE_WORD_FOLDED_LIST: { folded: string; entry: GlossaryEntry }[] = [];

for (const entry of ALL_LOOKUP_ENTRIES) {
  for (const alias of entry.aliases) {
    const fAlias = foldDiacritics(alias)
      .replace(/[^a-z0-9\u0400-\u04ff\u0530-\u058f\u10a0-\u10ff\s'-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (fAlias && !EXACT_LOOKUP_MAP.has(fAlias)) {
      EXACT_LOOKUP_MAP.set(fAlias, entry);
    }
    const strippedAlias = normalizeLookupKey(alias);
    if (strippedAlias && !EXACT_LOOKUP_MAP.has(strippedAlias)) {
      EXACT_LOOKUP_MAP.set(strippedAlias, entry);
    }
    if (fAlias.length >= 5 && !fAlias.includes(' ')) {
      const isCyrillic = /^[\u0400-\u04ff]+$/.test(fAlias);
      if (isCyrillic || fAlias.length >= 8) {
        const stemKey = isCyrillic ? fAlias.slice(0, 5) : fAlias.slice(0, 8);
        if (!SINGLE_WORD_STEM5_MAP.has(stemKey)) {
          SINGLE_WORD_STEM5_MAP.set(stemKey, entry);
        }
        SINGLE_WORD_FOLDED_LIST.push({ folded: fAlias, entry });
      }
    }
  }
}

export function findGlossaryMatch(fragment: string): GlossaryEntry | null {
  const directFolded = foldDiacritics(fragment)
    .replace(/[^a-z0-9\u0400-\u04ff\u0530-\u058f\u10a0-\u10ff\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!directFolded) return null;

  const directHit = EXACT_LOOKUP_MAP.get(directFolded);
  if (directHit) return directHit;

  const strippedNorm = normalizeLookupKey(fragment);
  if (strippedNorm) {
    const normHit = EXACT_LOOKUP_MAP.get(strippedNorm);
    if (normHit) return normHit;
    if (!strippedNorm.includes(' ') && strippedNorm.length > 4 && /[sx]$/.test(strippedNorm)) {
      const singular = strippedNorm.slice(0, -1);
      const singularHit = EXACT_LOOKUP_MAP.get(singular);
      if (singularHit) return singularHit;
    }
  }
  return null;
}

function findSingleWordStemMatch(foldedWord: string): GlossaryEntry | null {
  const isCyrillic = /^[\u0400-\u04ff]+$/.test(foldedWord);
  if (isCyrillic) {
    if (foldedWord.length < 5) return null;
    const stem5 = foldedWord.slice(0, 5);
    const stemHit = SINGLE_WORD_STEM5_MAP.get(stem5);
    if (stemHit) return stemHit;
    for (const item of SINGLE_WORD_FOLDED_LIST) {
      if (/^[\u0400-\u04ff]+$/.test(item.folded) && item.folded.startsWith(stem5)) {
        return item.entry;
      }
    }
    return null;
  }

  if (foldedWord.length >= 8) {
    const stem8 = foldedWord.slice(0, 8);
    const stemHit = SINGLE_WORD_STEM5_MAP.get(stem8);
    if (stemHit) return stemHit;
  }
  return null;
}

function getPrefixForLang(rule: PrefixRule, lang: ExpenseTemplateLang): string {
  switch (lang) {
    case 'ru':
      return rule.ruPrefix;
    case 'en':
      return rule.enPrefix;
    case 'hy':
      return rule.hyPrefix;
    case 'ka':
      return rule.kaPrefix;
    default:
      return rule.frPrefix;
  }
}

const STOPWORDS_TO_SKIP = new Set([
  'и',
  'для',
  'по',
  'в',
  'на',
  'с',
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'un',
  'une',
  'et',
  'a',
  'au',
  'aux',
  'pour',
  'en',
  'sur',
  'sous',
  'for',
  'and',
  'of',
  'the',
  'with',
  '&',
]);

function tokenizePhrasePreservingElisions(cleanText: string): string[] {
  return cleanText
    .replace(/[’`]/g, "'")
    .replace(/\b(?:d|l|qu|s|c)'/gi, '')
    .split(/\s+/)
    .filter(Boolean);
}

export function translateAutomotiveComposite(
  cleanText: string,
  sourceLang: ExpenseTemplateLang,
  targetLang: ExpenseTemplateLang
): string {
  if (sourceLang === targetLang) return cleanText;

  // 1. Direct full-phrase lookup
  const exact = findGlossaryMatch(cleanText);
  if (exact) return exact.labels[targetLang];

  // 2. Separator chunks (e.g. "A / B", "A & B", "A + B")
  if (/[\/&+]/.test(cleanText)) {
    const sepMatch = cleanText.match(/^(.+?)\s*([\/&+])\s*(.+)$/);
    if (sepMatch) {
      const left = translateAutomotiveComposite(sepMatch[1].trim(), sourceLang, targetLang);
      const right = translateAutomotiveComposite(sepMatch[3].trim(), sourceLang, targetLang);
      const joiner = sepMatch[2] === '+' ? ' + ' : sepMatch[2] === '&' ? ' & ' : ' / ';
      if (left !== sepMatch[1].trim() || right !== sepMatch[3].trim()) {
        return `${left}${joiner}${right}`.slice(0, 140);
      }
    }
  }

  // 3. French head-noun + complement structure (e.g. "Protection de disque de frein", "Support d'étrier de frein")
  if (sourceLang === 'fr') {
    for (const rule of COMPOUND_PREFIX_RULES) {
      const m = cleanText.match(rule.pattern);
      if (m) {
        const remainder = cleanText.slice(m[0].length).trim();
        if (remainder) {
          const translatedTail = translateAutomotiveComposite(remainder, sourceLang, targetLang);
          if (translatedTail && translatedTail !== remainder) {
            const prefix = getPrefixForLang(rule, targetLang);
            const lowerTail = translatedTail.charAt(0).toLowerCase() + translatedTail.slice(1);
            return `${prefix} ${lowerTail}`.slice(0, 140);
          }
        }
      }
    }
  }

  // 4. Greedy multi-word n-gram lookup (4 -> 3 -> 2 -> 1 words)
  const rawTokens = tokenizePhrasePreservingElisions(cleanText);
  if (rawTokens.length > 1) {
    const outTokens: string[] = [];
    let translatedAny = false;
    let idx = 0;

    while (idx < rawTokens.length) {
      let matchedSpan = 0;
      for (const span of [4, 3, 2]) {
        if (idx + span <= rawTokens.length) {
          const slice = rawTokens.slice(idx, idx + span).join(' ');
          const match = findGlossaryMatch(slice);
          if (match) {
            const val = match.labels[targetLang];
            outTokens.push(outTokens.length === 0 ? val : val.charAt(0).toLowerCase() + val.slice(1));
            translatedAny = true;
            matchedSpan = span;
            break;
          }
        }
      }
      if (matchedSpan > 0) {
        idx += matchedSpan;
        continue;
      }

      const single = rawTokens[idx];
      const lowerSingle = foldDiacritics(single);
      if (STOPWORDS_TO_SKIP.has(lowerSingle)) {
        if (targetLang === 'fr' && (lowerSingle === 'и' || lowerSingle === 'and')) outTokens.push('et');
        else if (targetLang === 'en' && (lowerSingle === 'и' || lowerSingle === 'et')) outTokens.push('and');
        else if (targetLang === 'ru' && (lowerSingle === 'et' || lowerSingle === 'and')) outTokens.push('и');
        else if (targetLang === 'hy' && (lowerSingle === 'и' || lowerSingle === 'et' || lowerSingle === 'and')) outTokens.push('և');
        else if (targetLang === 'ka' && (lowerSingle === 'и' || lowerSingle === 'et' || lowerSingle === 'and')) outTokens.push('და');
        idx += 1;
        continue;
      }

      const singleMatch =
        findGlossaryMatch(single) ||
        findSingleWordStemMatch(lowerSingle);

      if (singleMatch) {
        const val = singleMatch.labels[targetLang];
        outTokens.push(outTokens.length === 0 ? val : val.charAt(0).toLowerCase() + val.slice(1));
        translatedAny = true;
      } else {
        outTokens.push(single);
      }
      idx += 1;
    }

    if (translatedAny) {
      return outTokens.join(' ').slice(0, 140);
    }
  }

  // 5. Single-word stem fallback (Russian / French inflections)
  const foldedSingle = foldDiacritics(cleanText);
  if (foldedSingle.length >= 5 && !foldedSingle.includes(' ')) {
    const stemMatch = findSingleWordStemMatch(foldedSingle);
    if (stemMatch) {
      return stemMatch.labels[targetLang];
    }
  }

  return cleanText;
}
