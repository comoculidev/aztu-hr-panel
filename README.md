# AzTU HR paneli

Universitet girişindəki üz tanıma sisteminin ([Face_recognation](https://github.com/AzadSkairipa/Face_recognation),
branch `server-panel-test`) əməkdaş keçidlərini qəbul edən və HR üçün göstərən veb panel.

- **Kamera sistemi** (192.0.2.77) olduğu kimi işləyir; əməkdaş keçidlərini və əməkdaş siyahısını (şəkli ilə) bu serverə
  API ilə göndərir. Server əlçatmaz olanda hadisələr kamera kompüterində növbədə gözləyir, itmir.
- **Bu server** (192.0.2.50): Node.js + SQLite. Login → səhifələr:
  1. **Ümumi görünüş** — ümumi keçid, əməkdaş keçidi, işə gələn əməkdaş, tələbə və tanınmayan sayı; bu gün binada olan,
     gecikən; saat/gün qrafiki; son hadisələr (kamera və növ filtri, 15 san-da bir yenilənir); kamera sisteminin siqnalı.
  2. **Əməkdaşlar** — axtarış (ad, soyad, ata adı, şöbə, vəzifə; "Eli" = "Əli"), şöbə və vəzifə filtri, bu günün
     vəziyyəti üzrə düymələr (binadadır / çıxıb / gəlməyib / gecikib). Əməkdaşın kartı: şəkli, bu gün gəliş/çıxış,
     **günün zaman xətti** (binada / kənarda / iş qrafiki), **kənarda olduğu vaxtlar** — həm saat aralığı, həm müddət
     (`13:35 → 14:44 · 1 saat 9 dəq`) və cəmi, keçidlər, tarixçə (hər gün mini zaman xətti ilə) + Excel.
  3. **Hadisələr** — tanınmayan keçidlər kameranın çəkdiyi üz şəkli ilə (son 30 gün). Ayrı-ayrı süzgəc: tarix
     (bu gün, dünən, son 7 / 30 gün, gün seçimi), qapı (kamera), saat aralığı; karta klik → böyük şəkil və
     "Bu adamın bütün keçidləri" (sistemin yad adama verdiyi G-nömrəsi ilə — başqa qapılarda və qayıdanda).
     "Yalnız şəkilli" süzgəci. Şəkil gəlmirsə, səhifə səbəbini yazır: kamera kompüterindəki proqram köhnədir
     (`git pull` + xidməti yenidən başlatmaq) və ya `konfiq.toml`-da `taninmayan_sekli = false`.
  4. **Hesabat** — gün, ay, son 7 gün və ya aralıq; şöbə, vəzifə, axtarış; sıralanan, səhifələnən (25 / 50 / 100 / 200 sətir) xülasə cədvəli (davamiyyət %,
     gəlmədiyi gün, işdə, kənarda, gecikmə, orta gəliş); əməkdaşa klik → yan pəncərədə onun günləri və öz Excel-i;
     **Excel-ə çıxar** — ekranda nə seçilibsə (Xülasə, Gündəlik, Parametrlər vərəqləri).
     Hər əməkdaşın **giriş, çıxış və cəmi keçid sayı** (sütun, sıralanır) və **keçid sayı süzgəci** (ən az — ən çox);
     süzgəc Excel-ə də düşür.
  5. **Ən çox keçid** — əməkdaşlar giriş-çıxış sayına görə (çoxdan aza): cəmi / giriş / çıxışa görə sıralama, səhifələnən
     (25 / 50 / 100 / 200 sətir), keçid sayı süzgəci, tarix, şöbə, vəzifə, axtarış; sətrə klik → əməkdaşın kartı. Yalnız əməkdaşlar
     (tələbə və tanınmayan HR-a adsız gəlir).
  6. **Məzuniyyətlər** — məzuniyyət, ödənişli məzuniyyət və ezamiyyət: yaratmaq, dəyişmək, silmək; hazırda / gələcək /
     bitmiş. "Məzuniyyət yarat" əməkdaşın kartında və şöbənin səhifəsində də var.
  7. **Şöbələr** — rəsmi bölmələr (rəhbərlik, fakültə, kafedra, şöbə/departament, mərkəz/institut) və "Təyin olunmayıb";
     şöbənin işçiləri, "Şöbəni dəyiş", **Tabel yarat** (panel cədvəli + Excel), bayram günləri, təkrar qeydlər.
  - Açıq / tünd tema (yan menyuda), mobil görünüş, "son yenilənmə" vaxtı.

Dizayn və API razılaşması: [docs/dizayn.md](docs/dizayn.md).

> Sənədlərdəki ünvanlar nümunədir: **192.0.2.50** — HR serveri, **192.0.2.77** — kamera kompüteri. Həqiqi ünvanlar
> yalnız git-ə düşməyən fayllarda yazılır: serverdə `.env` (`INGEST_IP`), kamera kompüterində `konfiq.toml` (`[hr_server] url`).

## İş vaxtı qaydası
- **Gəliş** = günün ilk girişi, **çıxış** = günün son çıxışı.
- Gün içində çıxıb qayıtma (məs. 14:00 çıxıb 15:00 qayıdıb) iş çıxışı sayılmır — **işdə olmama** vaxtıdır.
- **İşdə olma** = (çıxış − gəliş) − işdə olmama.
- Kamera keçidi görməyibsə (giriş və ya çıxış yoxdur), sətirdə qeyd yazılır və əməkdaşın əleyhinə təxmin edilmir.
- Gecikmə və erkən çıxış **əməkdaşın öz iş qrafikinə** görədir (aşağıya bax); qrafiki təyin olunmayan əməkdaş üçün
  `.env`-dəki `IS_BASLAMA`, `IS_BITME` (standart 09:00–18:00). İş günləri B.e.–Cümə.

## İş qrafiki və kadr siyahısı
- Menyuda **İş qrafiki**: şablonlar (Tam 1 ştat 09:00–17:30, 0,75 ştat 09:00–16:00, 0,5 ştat 09:00–13:00, 0,25 ştat
  09:00–11:00, Qısaldılmış 09:00–16:30, Natamam 09:00–13:00). Şablonun saatı dəyişəndə seçilən tarixdən bütün
  əməkdaşlarına tətbiq olunur.
- **Kadr siyahısı yüklə** (Əməkdaşlar və ya İş qrafiki səhifəsində): kadr şöbəsinin Excel-i. Adlar kamera bazası ilə
  tutuşdurulur (ə = a = e), hər əməkdaşa "Əsas" iş yerinin ştatı/iş vaxtına görə şablon təyin olunur. Kamera bazasında
  eyni adamın bir neçə qeydi varsa (vəzifə fərqli yazılıb) qrafik hamısına yazılır; Excel-də adaşlar vəzifə/şöbəyə görə
  ayrılır. Nəticə: tapılan əməkdaş, ehtimal (ad 1 hərf və ya ata adı fərqli — "Təsdiqlə" / "Hamısını təsdiqlə"),
  çoxmənalı (seçib təsdiqlə), sistemdə yoxdur (Excel kimi endirilir), sistemdə var amma kadr siyahısında yoxdur
  (kartdan əl ilə). HR-in təsdiqi yadda qalır (`kadr_esleme`) — növbəti yükləmədə soruşulmur.
  Pin kod (FİN), təvəllüd, cins oxunmur və saxlanmır.
- Əməkdaş kartında **İş qrafiki → Dəyiş**: şablon və ya fərdi saat, qüvvəyə minmə tarixi ilə. Əl ilə qoyulan qrafik
  Excel yenidən yüklənəndə dəyişmir.
- Bütün dəyişikliklər tarixlə qüvvəyə minir: keçmiş günlər həmişə o günkü qrafiklə hesablanır, köhnə hesabatlar dəyişmir.
- Hadisəsi olmayan iş günü "gəlməyib" sayılır (bayram təqvimindəki günlər yox).

## Şöbələr və tabel
- Rəsmi bölmələr `src/sobeSiyahisi.js`-dədir (kadr siyahısının "Müəssisənin adı" sütunu; sektor, qrup və xidmət ana
  bölməyə qoşulur). Əməkdaşın şöbəsi: HR-in paneldəki seçimi (`sobe_teyinat`, siyahı yenilənəndə qalır) → kameradakı
  yazılış → "Təyin olunmayıb". Yazılışda yalnız hərf səhvləri, boşluq və növ sözü ("kafedrası") fərqi bağışlanır;
  qısaltma və köhnə adlar siyahıdakı `yazilislar`-dadır. Birmənalı olmayan ("IT", "KT") təxmin edilmir, HR seçir.
- **Tabel** xanası: işdə olduğu saat, tam saata yuvarlanır (7:30 → 8), nahar çıxılmır. `i` — şənbə/bazar, `B` — bayram,
  `q` — iş günü gəlməyib; istirahət/bayramda işləyibsə saat yazılır. "İşə çıxdığı günlərin sayı" — saatı 0-dan böyük günlər.
- Çıxış görünməyibsə qrafikin sonu, giriş görünməyibsə qrafikin əvvəli götürülür; mümkün deyilsə (məs. gecə növbəsi)
  xana boş qalır (istirahət günü — `i`/`B`). Belə xanalar paneldə rənglidir, səbəbi üzərinə gələndə görünür.
- `q` yazılmır: yalnız paneldən əlavə olunan kadr (kamera onu tanımır — sətri əl ilə doldurun), bu gün və gələcək, əməkdaş sistemə düşməmişdən əvvəl, işdən çıxandan sonra, heç bir əməkdaşın keçidi
  gəlməyən gün (panel xəbərdarlıq edir). **Bir kamera serveri HR-a qoşulu deyilsə, onun gördüyü keçidlər burada yoxdur və
  əməkdaş səhvən `q` ala bilər** — tabeldən əvvəl bütün serverlərin qoşulu olduğunu yoxlayın.
- Hər təqvim ayı Excel-də ayrı vərəqdir (A4 albom); ata adı və imza yerləri boşdur.
- **Təkrar qeydlər**: adı və soyadı eyni olan qeydlər təklif olunur; HR təsdiqləsə, tabeldə keçidləri birlikdə hesablanır.

## Məzuniyyət, ödənişli məzuniyyət, ezamiyyət
- Əməkdaş + tarix aralığı (son gün daxildir) + istəyə görə qeyd. Aralıqdakı **iş günləri "gəlməyib" sayılmır**: Ümumi
  görünüş, Əməkdaşlar, kart, Hesabat (ayrıca sayılır, davamiyyət faizini azaltmır), Excel və tabel eyni qaydadadır
  (`src/mezuniyyet.js`).
- Tabeldə **M** — məzuniyyət, **ÖM** — ödənişli məzuniyyət, **E** — ezamiyyət; şənbə-bazar `i`, bayram `B` qalır. Ezamiyyət
  günü "İşə çıxdığı günlərin sayı"na daxildir, məzuniyyət yox.
- Məzuniyyət vaxtı kamerada görünübsə, tabeldə kod qalır və xana işarələnir; Hesabatda keçidləri görünür, gecikmə və
  erkən çıxış sayılmır.
- Eyni adamın məzuniyyətləri kəsişə bilməz. Təsdiqlənmiş təkrar qeydlər bir adamdır: birinə yazılan hamısına aiddir.

## Kadr əlavə etmə, şəkil linki, redaktə və silmə
- **Əməkdaşlar → Kadr əlavə et**: ad, soyad (məcburi), ata adı, şöbə, vəzifə, iş qrafiki şablonu. Yadda saxlananda
  pəncərədə **QR kod və link** çıxır: telefonla skan edin, kamera açılır, şəkil çəkib **"Kadrı əlavə et"** basın — şəkil
  kadrın kartına düşür (pəncərə özü görür). Alternativ: "Kompüterdən yüklə".
- Link **24 saat** etibarlıdır və **bir dəfə** işləyir; kartdakı "Şəkil linki" yenisini yaradır (köhnəsi bağlanır).
  Telefon panelin şəbəkəsində (universitet Wi-Fi) olmalıdır. Panel `localhost` ilə açılıbsa və ya nginx arxasındadırsa
  `.env`-də `PANEL_URL` təyin edin (məs. `PANEL_URL=http://192.0.2.50:3000`).
- Şəkil yalnız paneldə saxlanır, **üz tanıma sisteminə (kamera kompüterinə) getmir**.
- Kartda **Redaktə et** və **Sil** hər əməkdaş üçündür. Kameradan gələn əməkdaşın redaktəsi "HR düzəlişi" kimi saxlanır —
  kamera siyahısı onu yenidən yazmır; silinən əməkdaş gizlədilir (keçmiş hadisələri hesabatda qalır) və kamera onu geri
  qaytarmır. Paneldən əlavə olunan kadr kamera siyahısında olmadığı üçün deaktiv olmur.

## Quraşdırma (server 192.0.2.50)
Node.js ≥ 22.13 lazımdır (daxili `node:sqlite` üçün; tövsiyə: 24 LTS).

```bash
sudo useradd --system --home /opt/aztu-hr-panel aztu-hr
sudo git clone <bu repo> /opt/aztu-hr-panel && cd /opt/aztu-hr-panel
sudo npm ci --omit=dev
sudo cp .env.example .env && sudo nano .env       # INGEST_ACAR, INGEST_IP=192.0.2.77
sudo mkdir -p data && sudo chown -R aztu-hr: data .env && sudo chmod 600 .env
sudo -u aztu-hr npm run istifadeci -- hr.admin admin     # ilk istifadəçi (parol gizli soruşulur)
sudo cp deploy/aztu-hr-panel.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now aztu-hr-panel
```
Panel: `http://192.0.2.50:3000`. Yalnız daxili şəbəkədə; internetə açılmamalıdır. HTTPS lazımdırsa nginx arxasına qoyun
və `.env`-də `TEHLUKESIZ_KUKI=true`, `PROXY_ETIBAR=true` yazın.

**Firewall:** 3000 portu HR kompüterlərinə və kamera kompüterinə (192.0.2.77) açıq olsun, qalanlarına bağlı.

### İstifadəçilər
```bash
npm run istifadeci -- <ad> [admin|hr]     # yarat və ya parolu dəyiş
npm run istifadeci -- --siyahi
npm run istifadeci -- --sondur <ad>       # girişi bağla
```
Parol ən azı 10 simvoldur; 5 səhv cəhddən sonra həmin IP + ad 15 dəqiqə bloklanır.

### Əməkdaş siyahısına düşmüş tələbələr
Kamera bazasında bəzi tələbələrin vəzifəsi yerində status, qrup kodu və ya ixtisas yazılıb, ona görə kamera onları
əməkdaş kimi göndərə bilər. HR serveri özünü qoruyur (`src/telebe.js`), kameranın versiyasından asılı deyil:
- **Tələbə** (məlum yazılışlar — kamera ilə eyni qayda): yeni gələn qəbul edilmir, adı saxlanmır; əvvəldən olan gizlədilir.
- **Vəzifəsi tanınmayan**: görünmür, "yoxlanmalı" olur və HR-in qərarını gözləyir. Yəni panel yalnız vəzifəsi tanınan
  adamı göstərir. Yeni real vəzifə yarananda kökü `VEZIFE_KOKLERI`-nə əlavə edin (və ya HR "Əməkdaşdır" seçsin).
- Onların keçidi də "əməkdaş" sayılmır — köhnə kamera belə göndərsə də. Gizlədilən heç bir səhifədə və sayda yoxdur.
- **Əməkdaşlar → Tələbə və yoxlanmalı**: gizlədilənlərin siyahısı. "Əməkdaşdır" özünü və keçidlərini qaytarır; kartdakı
  "Tələbədir" gizlədir. HR-in qərarı qaydadan və kameradan üstündür.
- Server hər açılanda və hər əməkdaş siyahısı gələndə hamısı yenidən yoxlanır. Gizlətmə heç nə silmir, geri qaytarılır.

Dəqiq tələbələrin adını və şəklini **həmişəlik** silmək istəsəniz (bu geri qaytarılmır; "yoxlanmalı" silinmir):
```bash
npm run telebe-temizle              # yalnız siyahını göstərir, heç nə dəyişmir
npm run telebe-temizle -- --sil     # adı və şəkli silinir; keçidləri adsız "tələbə" keçidi olaraq qalır
```

### Server Windows-dadırsa
```powershell
cd C:ztu-hr-panel
npm ci --omit=dev
copy .env.example .env      # notepad .env — INGEST_ACAR, INGEST_IP
npm run istifadeci -- hr.admin admin
npm start                   # sınaq üçün; daimi iş üçün aşağıdakı tapşırıq
```
Avtomatik başlama: Task Scheduler → "At startup", istifadəçi: SYSTEM, proqram `node`, arqument `src\server.js`,
"Start in": `C:ztu-hr-panel`. Firewall: `New-NetFirewallRule -DisplayName "AzTU HR" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow`.

## Kamera sistemini qoşmaq (192.0.2.77)
1. Açar yaradın: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
2. Serverin `.env`-ində `INGEST_ACAR=<açar>`, `INGEST_IP=192.0.2.77`.
3. Kamera kompüterində `deploy/muhit.env`-ə `HR_API_ACAR=<eyni açar>`, `konfiq.toml`-a:
   ```toml
   [hr_server]
   url = "http://192.0.2.50:3000"
   acar = "${HR_API_ACAR}"
   ```
4. Bağlantını yoxlayın (kameralar açılmır, parol lazım deyil):
   ```
   python uz_tanima_test.py --konfiq konfiq.toml --hr-yoxla
   ```
   `✔ Açar və IP düzdür` görünməlidir; `✖` olsa, sətir nəyin səhv olduğunu deyir (server cavab vermir / açar / IP).
5. Kamera xidmətini yenidən başladın. Panelin yan menyusunda "Kameralar onlayn" görünür; əməkdaş siyahısı və
   şəkillər (240 px) bir neçə dəqiqəyə gəlir.

### Bir neçə kamera serveri
- Serverin `.env`-ində IP-ləri vergüllə yazın və HR serverini yenidən başladın:
  `INGEST_IP=192.0.2.77,192.0.2.78`. Yalnız dəqiq IP (diapazon / `/24` yox). nginx arxasındadırsa `PROXY_ETIBAR=true`.
- Açar hamısı üçün birdir: hər kamera kompüterinin `muhit.env`-ində eyni `HR_API_ACAR`.
- Kamera adları serverlər arasında təkrarlanmamalıdır (hadisə yalnız kamera adı ilə yazılır: iki `T1` qarışar).
- Siqnal hər server üçün ayrıca saxlanılır: yan menyu hamısı onlayndırsa "Kameralar onlayn", biri susubsa
  "1/2 server onlayn · cavab vermir: <IP>" göstərir (üzərinə gələndə hər server ayrıca).
- Əməkdaş yalnız **heç bir** server onu göndərməyəndə deaktiv olur (serverlərin bazası fərqli ola bilər).
  Server `INGEST_IP`-dən çıxarılanda onun əməkdaş siyahısı sonrakı ilk göndərişdə silinir.
- Köhnə versiyadan keçəndə: hər server ilk dəfə öz siyahısını göndərənə qədər (bir neçə dəqiqə) yalnız başqa serverdə
  olan əməkdaş bir dəfə deaktiv görünə bilər — o server siyahısını göndərən kimi yenidən aktiv olur.

## Canlı test — yoxlama siyahısı
1. **Server:** brauzerdə `http://<server>:3000/api/saglamliq` → `{"ok":true,"kameraApi":true}`.
2. **Giriş:** `http://<server>:3000` → login → "Ümumi görünüş" açılır.
3. **Bağlantı:** kamera kompüterində `--hr-yoxla` → `✔`. Yan menyuda "Kameralar onlayn · T1, T2, …".
4. **Əməkdaş siyahısı:** "Əməkdaşlar" səhifəsində sayı bazadakı əməkdaş sayına bərabərdir (tələbələr yoxdur), şəkillər var.
5. **Keçid:** bazada olan bir əməkdaş giriş kamerasından keçir → 15 san ərzində "Son hadisələr"də adı, "Bu gün diqqət"
   → "Binada" siyahısında görünür.
6. **Kənarda olma:** həmin əməkdaş çıxış kamerasından çıxıb bir neçə dəqiqə sonra qayıdır → kartında zaman xəttində
   zolaqlı hissə, "Kənarda olduğu vaxt": `HH:MM → HH:MM · N dəq`, "Cəmi kənarda".
7. **Server düşəndə:** serveri dayandırın, bir neçə keçid edin, serveri başladın → keçidlər itmədən gəlir
   (kamera logunda "HR server yenidən əlçatandır").
8. **Excel:** "Hesabat" → "Excel-ə çıxar" → Xülasə, Gündəlik (kənarda olduğu vaxtlar + cəmi), Parametrlər vərəqləri.

Problem olsa: serverdə `journalctl -u aztu-hr-panel` (və ya `npm start` çıxışı), kamera kompüterində
`<cixis>/log/aztu.log` — "HR server" sətirləri.

## Məxfilik
- Tələbə keçidləri adsız gəlir (yalnız say). Tələbəyə oxşayan qeyd əməkdaş siyahısına qəbul edilmir
  (`src/telebe.js`, kamera ilə eyni qayda). Tanınmayanın kameradakı üzü (200 px) gəlir və **30 gün** saxlanır
  (`SEKIL_SAXLAMA_GUN`), sonra avtomatik silinir; kamera tərəfində `taninmayan_sekli = false` ilə söndürülür.
  Üz vektoru, əməkdaş və tələbənin kamera şəkli serverə gəlmir.
- `data/` (baza), `.env` git-ə düşmür. Bazanı ehtiyat nüsxə edin: `sqlite3 data/hr.db ".backup hr-$(date +%F).db"`.
- Kamera API-si: Bearer açar + IP icazəsi. Panel: sessiya kukisi (HttpOnly, SameSite=Strict), CSP, parol scrypt ilə.

## İnkişaf
```bash
npm install
npm test                 # iş vaxtı, axtarış, API, hesabat, Excel, tanınmayanlar, kadr, şöbələr, tabel, məzuniyyət
npm start                # .env-dən oxuyur
```
Bilinən: `npm audit` exceljs-in daxili asılılığında (minimatch, arxiv yaradılması) orta səviyyəli xəbərdarlıq göstərir;
panel istifadəçi mətnini o koda ötürmür. exceljs yeniləndikdə yoxlayın.
