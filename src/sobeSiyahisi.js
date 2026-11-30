// Universitetin rəsmi bölmələri (kadr siyahısı, 03.11.2026 — yalnız "Müəssisənin adı" sütunu).
// Qayda (HR, 30.11.2026): sektor, qrup və xidmət ana bölməyə qoşulur (adı orada `yazilislar`-dadır); kafedralar,
// departament/mərkəz/institut içindəki şöbələr və ayrıca obyektlər ayrı bölmədir; dekanlıq fakültənin özüdür; oxşar
// rəsmi adlar birləşdirilmir. `yazilislar` — kamera bazasındakı, adı hərf fərqindən çox dəyişən yazılışlar
// (qısaltma, sözün yeri, köhnə ad); hərf səhvləri buraya yazılmır, onları sobe.js özü tapır.
// `elle` — eyni adlı ikinci rəsmi bölmə: avtomatik seçilmir, HR paneldən təyin edir.

export const NOVLER = [
  ['rehberlik', 'Rəhbərlik'], ['fakulte', 'Fakültələr'], ['kafedra', 'Kafedralar'],
  ['sobe', 'Şöbə və departamentlər'], ['merkez', 'Mərkəz, institut və digər'],
];

const ENERGETIKA = 'Energetika fakültəsi';
const MASIN = 'Maşınqayırma və metallurgiya fakültəsi';
const NEQLIYYAT = 'Nəqliyyat və logistika fakültəsi';
const SENAYE = 'Sənaye iqtisadiyyatı və menecment fakültəsi';
const XUSUSI = 'Xüsusi texnika və texnologiya fakültəsi';
const ITT = 'İnformasiya texnologiyaları və telekommunikasiya fakültəsi';
const MALIYYE = 'Maliyyə və Mühasibat departamenti';
const INFRA = 'İnfrastrukturun idarə edilməsi departamenti';
const KITABXANA = 'Kitabxana-İnformasiya Mərkəzi';
const YTI = 'Yüksək təhsil institutu';

const b = (nov, ad, { ana = '', yazilislar = [], elle = false } = {}) => ({ nov, ad, ana, yazilislar, elle });

export const BOLMELER = [
  b('rehberlik', 'Rəhbərlik'),
  b('rehberlik', 'Müşavirlik heyəti', { yazilislar: ['Musavirlik'] }),
  b('rehberlik', 'Elmi katiblik', { yazilislar: ['Elmi katib'] }),

  b('fakulte', ENERGETIKA),
  b('fakulte', MASIN, { yazilislar: ['Masinqayirma ve metarologiya dekanligi'] }),
  b('fakulte', NEQLIYYAT, { yazilislar: ['Neqliyyat dekanligi'] }),
  b('fakulte', SENAYE),
  b('fakulte', XUSUSI),
  b('fakulte', ITT, { yazilislar: ['ITT', 'ITT fakultesi', 'ITT fakultesi dekan muavini'] }),

  b('kafedra', 'Elektrotexnika', { ana: ENERGETIKA, yazilislar: ['Elektrik texnika'] }),
  b('kafedra', 'Energetika və dayanıqlı enerji texnologiyaları', { ana: ENERGETIKA }),
  b('kafedra', 'Enerji effektivliyi və yaşıl enerji texnologiyaları', { ana: ENERGETIKA,
    yazilislar: ['Enerji effektivliyi ve yasil enerji texnologiyalari magistratura'] }),
  b('kafedra', 'Mexatronika və proseslərin avtomatlaşdırılması', { ana: ENERGETIKA,
    yazilislar: ['Mexatronika', 'Mexatronika kafedrasi', 'Mexatronika proseslerin avtomatlasdirilmasi'] }),
  b('kafedra', 'Mühəndis fizikası və elektronika', { ana: ENERGETIKA,
    yazilislar: ['Fizika kafedrasi', 'Fizika ve elektronika kafedrasi', 'Muhendis fizikazi elektronika kafedrasi'] }),
  b('kafedra', 'Kimya texnologiya, təkrar emal və ekologiya kafedrası', { ana: MASIN,
    yazilislar: ['Kimya texnologiya tekrar emal kafedrasi', 'Kimya texnologiya tekrar emal texnologiya',
      'Kimya texnologiya texniki emal ve ekologiya', 'Kimya texnologiyalari'] }),
  b('kafedra', 'Maşınqayırma texnologiyası kafedrası', { ana: MASIN }),
  b('kafedra', 'Metallurgiya və materiallar texnologiyası kafedrası', { ana: MASIN, yazilislar: ['Metallurgiya kafedrasi'] }),
  b('kafedra', 'Mexanika və maşın dizaynı', { ana: MASIN, yazilislar: ['Masin dizayni ve mexanika kafedrasi'] }),
  b('kafedra', 'Maşın dizaynı və sənaye texnologiyaları', { ana: 'Maşınqayırma və robototexnika fakültəsi' }),
  b('kafedra', 'Kimya texnologiya, təkrar emal və ekologiya', { ana: 'Metallurgiya və kimya texnologiya fakültəsi', elle: true }),
  b('kafedra', 'Nəqliyyat logistikası və hərəkətin təhlükəsizliyi', { ana: NEQLIYYAT,
    yazilislar: ['Neqliyyat logistikasi ve HT', 'Neqliyyat logistika ve HT'] }),
  b('kafedra', 'Nəqliyyat texnikası və idarəetmə texnologiyaları', { ana: NEQLIYYAT,
    yazilislar: ['Neqliyyat texnologiyasi ve idareetme texnologiyalari'] }),
  b('kafedra', 'Biznesin idarə edilməsi kafedrası', { ana: SENAYE,
    yazilislar: ['Biznesin idare olunmasi', 'Biznesin idare etmesi'] }),
  b('kafedra', 'Humanitar fənnlər', { ana: SENAYE, yazilislar: ['Humanitar elmler kafedrasi'] }),
  b('kafedra', 'Rəqəmsal iqtisadiyyat və maliyyə texnologiyaları kafedrası', { ana: SENAYE,
    yazilislar: ['RIMT', 'Reqemsal iqtisadiyyat', 'Reqemsal iqtisadiyyat ve maliyye texnologiyalari kafedrasi RIMT'] }),
  b('kafedra', 'Sənaye mühəndisliyi və davamlı iqtisadiyyat kafedrası', { ana: SENAYE,
    yazilislar: ['Senaye muhendisliyi ve iqtisadiyyat'] }),
  b('kafedra', 'Xarici dillər', { ana: SENAYE, yazilislar: ['Xarici dil kafedrasi', 'Xarici diller kafedrasi Sabah'] }),
  b('kafedra', 'Müdafiə sistemləri və texnoloji inteqrasiya', { ana: XUSUSI,
    yazilislar: ['Mudafie sistemleri kafedrasi', 'Mudafie sistemleri ve texnol'] }),
  b('kafedra', 'Xüsusi texnologiyalar və avadanlıqlar', { ana: XUSUSI,
    yazilislar: ['Xususi texnika ve avadanliqlar kafedrasi'] }),
  b('kafedra', 'Kibertəhlükəsizlik', { ana: ITT }),
  b('kafedra', 'Kompüter texnologiyaları', { ana: ITT }),
  b('kafedra', 'Mühəndis riyaziyyatı və süni intellekt', { ana: ITT,
    yazilislar: ['ITT Muhendis riyaziyyati ve suni intellekt', 'Suni intellekt ve muhendis riyaziyyati'] }),
  b('kafedra', 'Radiotexnika və telekommunikasiya', { ana: ITT, yazilislar: ['Radio texnologiya kafedrasi'] }),

  b('sobe', 'Analitik təhlil şöbəsi'),
  b('sobe', 'AzTU Şəhid ailələri və Vətən müharibəsi iştirakçıları xidməti', { yazilislar: ['Sehid aileleri ve onlarla is'] }),
  b('sobe', 'Beynəlxalq əlaqələr şöbəsi', { yazilislar: ['Beynelxalq elaqeler sobesi Ecnebi telebelerin qebulu sektoru',
    'Beynelxalq emekdasliq sobesi ecnebi telebe qebulu sektoru', 'Ecnebi telebelerin qebulu sektoru',
    'AzTU NEXTGEN Media Marketing qrupu', 'Beynelxalq layihelerin idare olunmasi sektoru',
    'Beynelxalq emekdasliq ve mubadile sektoru', 'Beynelxalq emekdasliqlar ve mubadile uzre qrup'] }),
  b('sobe', 'Bir pəncərə xidmət şöbəsi', { yazilislar: ['Bir pencere', '1 pencere', '1 pencere sobesi', 'Bir pencere sobesi',
    'Bir pencere xidmet', 'Bir pencere xidmeti sobesi', 'Bir pencere melumat xidmet sobesi',
    'Bir pencere ve melumat destek xidmeti', 'Bir pencere xidmet sobesi Emekdas resurs xidmeti',
    'Bir pencere xidmet sobesinin melumat ve destek xidmeti', 'Melumat ve destek xidmeti', 'Melumat ve destek sobesi',
    'Telebe isleri xidmeti', 'Emekdas resurs xidmeti'] }),
  b('sobe', 'Hüquq sektoru'),
  b('sobe', 'Keyfiyyətin təminatı şöbəsi'),
  b('sobe', 'Kommunikasiya şöbəsi', { yazilislar: ['Daxili koordinasiya qrupu', 'Tedbirlerin idare edilmesi qrupu'] }),
  b('sobe', MALIYYE, { yazilislar: ['Maliyye departamenti', 'Mliyye departamenti', 'Maliyye ve muhasibatliq', 'Maliyye muhasibat departamenti',
    'Satinalma techizat sektoru', 'Satinalma ve techizat sektoru', 'Anbar xidmeti'] }),
  b('sobe', 'Maliyyə şöbəsi', { ana: MALIYYE }),
  b('sobe', 'Mühasibat uçotu şöbəsi', { ana: MALIYYE, yazilislar: ['Muhasibat', 'Muhasibatliq',
    'Maliyye ve muhasibat departamenti Muhasibat ucotu sobesi'] }),
  b('sobe', 'Maliyyə şöbəsi', { ana: 'Maliyyə və Təminat departamenti', elle: true }),
  b('sobe', 'Mətbuat xidməti'),
  b('sobe', 'Protokol sektoru'),
  b('sobe', 'Sənədlər və müraciətlərlə iş şöbəsi'),
  b('sobe', 'Tədqiqat və inkişaf departamenti', { yazilislar: [
    'Akademik mukemmellik ve tedqiqatcilarin inkisafi sektoru', 'Beynelxalq tedqiqat emekdasligi ve layiheler sektoru',
    'Reytinqler ve performans qiymetlendirilmeleri sektoru', 'Tedqiqat ve inkisaf sektoru'] }),
  b('sobe', 'Tədqiqat, inkişaf və reputasiya departamenti', { yazilislar: [
    'Tedqiqat inkisaf ve reputasiya departamentinin reytinqler ve performans qiymetlendirmeleri sektoru'] }),
  b('sobe', 'Tədris şöbəsi', { yazilislar: ['Akademik melumatlarin idare edilmesi qrupu',
    'Ders cedveli ve auditoriyalarin idare edilmesi qrupu', 'Kurikulumun planlasdirma ve koordinasiya qrupu'] }),
  b('sobe', 'Tədrisin rəqəmsal idarə edilməsi şöbəsi', { yazilislar: ['Reqemsal tedrisin idare olunmasi sobesi'] }),
  b('sobe', 'Tələbələrlə iş və sosial fəaliyyətlər şöbəsi'),
  b('sobe', 'Xüsusi şöbə'),
  b('sobe', 'İnformasiya texnologiyaları departamenti', { yazilislar: ['IT departamenti', 'ITT departamenti',
    'Sistem ve sebeke qrupu'] }),
  b('sobe', INFRA, { yazilislar: ['Infrastrukturun idare edilmesi departamentinin'] }),
  b('sobe', 'Texniki istismar və təsərrüfat şöbəsi', { ana: INFRA }),
  b('sobe', 'Texniki istismar şöbəsi', { ana: INFRA }),
  b('sobe', 'Təsərrüfat şöbəsi', { ana: INFRA, yazilislar: ['Teseruffat'] }),
  b('sobe', 'Tələbə şəhərciyi', { ana: INFRA }),
  b('sobe', 'İdman sarayı', { ana: INFRA }),
  b('sobe', 'İnsan resursları şöbəsi'),
  b('sobe', 'Əməyin mühafizəsi və texniki təhlükəsizlik', { yazilislar: ['Emeyin muhafizesi ve TT sobesi',
    'Emek muhafizesi ve texniki tehlukesizlik sektoru'] }),

  b('merkez', '"Sabah" mərkəzi'),
  b('merkez', '"Ziya" qəzetinin redaksiyası', { yazilislar: ['Ziya qezeti redaksiyasi'] }),
  b('merkez', '2 saylı tədris binası'),
  b('merkez', 'AZCON Mühəndislik və Texnologiya Məktəbi (AzSET)', { yazilislar: ['AzSET'] }),
  b('merkez', 'AzTU Beynəlxalq Biznes Məktəbi'),
  b('merkez', 'AzTU Press nəşriyyatı'),
  b('merkez', 'AzTU Süni İntellekt Əsaslı Mühəndis Təhlükəsizliyi Mərkəzi'),
  b('merkez', 'AzTU TV studiyası'),
  b('merkez', 'AzTU İnkubasiya Mərkəzi'),
  b('merkez', 'Biotibbi mühəndislik institutu'),
  b('merkez', 'Data Elmi və Süni İntellekt institutu', { yazilislar: ['Data ve suni intellekt institutu'] }),
  b('merkez', 'Dayanıqlı inkişafın modelləşdirilməsi və maliyyə texnologiyaları institutu'),
  b('merkez', 'Distant və qiyabi təhsil Mərkəzi', { yazilislar: ['Qiyabi tehsil qrupu'] }),
  b('merkez', 'Enerji və dayanıqlı inkişaf institutu'),
  b('merkez', 'Karyera və Məşğulluq Mərkəzi'),
  b('merkez', 'Kibertəhlükəsizlik və Süni intelekt institutu'),
  b('merkez', KITABXANA, { yazilislar: ['Kitabxana ve informasiya merkezi'] }),
  b('merkez', 'Texniki Xidmətlər şöbəsi', { ana: KITABXANA }),
  b('merkez', 'İnformasiya xidmətləri şöbəsi', { ana: KITABXANA }),
  b('merkez', 'Logistika və Nəqliyyat institutu'),
  b('merkez', 'Müdafiə texnologiyaları və Kibertəhlükəsizlik institutu', {
    yazilislar: ['Kibertehlukesizlik ve mudafie texnologiyalari institutu'] }),
  b('merkez', 'Mühəndis Dizaynı Təhsil Mərkəzi'),
  b('merkez', 'Nabran İstirahət Mərkəzi'),
  b('merkez', 'SABAH proqramlarının koordinasiya mərkəzi'),
  b('merkez', 'Sənaye Dizaynı və Texnologiya institutu', { yazilislar: ['Senaye dizayni ve texnologiyalari'] }),
  b('merkez', 'Texnoloji transfer ofisi', { yazilislar: ['TTO'] }),
  b('merkez', 'Təhsildə İT və Metodik Dəstək institutu'),
  b('merkez', YTI, { yazilislar: ['YTI'] }),
  b('merkez', 'Doktorantura şöbəsi', { ana: YTI }),
  b('merkez', 'Magistratura şöbəsi', { ana: YTI, yazilislar: ['Magistr sobesi'] }),
  b('merkez', 'Ömürboyu öyrənmə məktəbi', { yazilislar: ['Omurboyu oyrenme', 'Omurboyu oyrenme merkezi'] }),
  b('merkez', 'İnformasiya Tədris Mərkəzi'),
];

/**
 * Birmənalı olmayan yazılışlar: avtomatik təyin olunmur ("Təyin olunmayıb"), yalnız təklif göstərilir ('' — təklif
 * də yoxdur). Məsələn "IT" həm departamentdə, həm müəllimdə yazılıb; "KT" Kompüter və ya Kimya texnologiyası ola bilər.
 */
export const QEYRI_MUEYYEN = {
  IT: 'İnformasiya texnologiyaları departamenti', IKT: 'İnformasiya texnologiyaları departamenti',
  'Informasiya texnologiyalari': 'İnformasiya texnologiyaları departamenti',
  'Kibertehlukesizlik fakultesi': 'Kibertəhlükəsizlik',
  'Radiotexnika ve telekommunikasiya fakultesi': 'Radiotexnika və telekommunikasiya',
  'Sabah qruplari': 'SABAH proqramlarının koordinasiya mərkəzi', Yataqxana: 'Tələbə şəhərciyi',
  'Enerji texnologiyalari institutu': 'Enerji və dayanıqlı inkişaf institutu',
  'Energetika ve yasil enerji texnologiyalari': 'Enerji effektivliyi və yaşıl enerji texnologiyaları',
  'Texnologiyalar ve avadanliqlar fakultesi': 'Xüsusi texnologiyalar və avadanlıqlar',
  'Mexanika ve masin dizayni ve senaye texnologiyalari': 'Mexanika və maşın dizaynı',
  'Kafedra KT': '', Biznes: '', Iqtisadiyyat: '', 'Umumi sobe': '',
};
