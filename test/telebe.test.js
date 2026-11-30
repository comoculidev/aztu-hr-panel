// Tələbə əməkdaş siyahısına düşməsin: qayda (kamera ilə eyni), serverdə təmizləmə.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bazaAc } from '../src/db.js';
import { linkYarat } from '../src/emekdasIdare.js';
import { qrafikYaz } from '../src/qrafik.js';
import { gizlenmelidir, telebedir, telebeleriSil, telebeleriTap, vezifeTaninir } from '../src/telebe.js';

test('qayda: vəzifədə rəqəm / tələbə sözü, şöbədə qrup kodu', () => {
  for (const v of ['STUDENT', 'Student', 'Telebe', 'MAGISTR', 'M225A4']) assert.equal(telebedir('ITT', v), true, v);
  for (const s of ['5226a', 'M225A4', '615A5', 'BA-25', '651i']) assert.equal(telebedir(s, 'MEXANIKA-MUHENDISLIYI'), true, s);
  for (const s of ['Kompyuter texnologiyalari', 'ITT', 'Kafedra 2', 'Tədris şöbəsi', 'IT-2 bolmesi', '']) {
    assert.equal(telebedir(s, 'DOSENT'), false, s);
  }
  assert.equal(telebedir('5226a', ''), false);      // vəzifə boşdur — bilinmir
});

test('qayda: tələbə sözü uzun vəzifə adının içindədirsə — əməkdaşdır (kamera ilə eyni)', () => {
  for (const v of ['students', 'ECNEBI-TELEBE', 'Tələbə', 'DOKTORANT']) assert.equal(telebedir('ITT', v), true, v);
  for (const v of ['TEHSIL-TELEBE-KREDIT-MUTEXESSISI', 'TELEBE-ISLERI-XIDMETI-MUTEXESSISI',
    'ECNEBI-TELEBELERIN-QEBULU-SEKTORUNUN-MUDIRI', 'MAGISTRATURA-SOBE-MUDIRI', 'Tələbə işləri müdiri']) {
    assert.equal(telebedir('Tədris şöbəsi', v), false, v);
  }
});

test('qayda: vəzifə yerinə ixtisas, MBA və tələbə statusu; real vəzifə üstündür (kamera ilə eyni)', () => {
  // nümunələr kamera layihəsinin tests/test_hesabat.py faylı ilə eynidir
  for (const [vezife, sobe] of [
    ['KOMP-ELMLERI', 'D'], ['KOMPUTER-ELMLERI', 'Ali'], ['Kompüter elmləri', ''], ['KIMYA-MUHENDISLIYI', 'Ali'],
    ['AEROKOSMIK-MUHENDISLIK', 'Ali'], ['QIDA-MUHENDISLIYI', 'Masinqayirma ve Metallurgiya'],
    ['IQTISADIYYAT', 'Ali'], ['IQTISADIYYATTEDRIS-INGILIS-DILI', 'Ali'], ['MENECMENT-INGILIS-DILINDE', 'Ali'],
    ['INFORMASIYA-TEXNOLOGIYALARI', 'Ali'], ['BIZNESIN-TESKILI-VE-IDARE-EDILMESI', 'Ali'],
    ['MBA-UMUMI-IDAREETME', ''], ['MBABUSINESS-ANALYTICS', ''], ['MBAIR', ''],
    ['RI', 'Risklerin idare olunmasi MBA'], ['ECNEBI', 'ITT'], ['ECNABI', 'MBA BB26iD'], ['HAZIRLIQ', 'I2'],
    ['HAZ', 'Hazirliq'], ['TALEBE', 'Talebe'], ['STAROSTA', ''], ['PHD', ''],
    ['PRAKTIKANT', 'Komputer muhendisliyi'],
  ]) assert.equal(telebedir(sobe, vezife), true, `${vezife} | ${sobe}`);
  for (const [vezife, sobe] of [
    ['MUHENDIS', 'Radiotexnika ve telekommunikasiya'], ['APARICI-MUHENDIS', 'Emeyin muhafizesi ve TT sobesi'],
    ['MUHENDIS-MEXANIK', 'Texniki istismar'], ['ELEKTRIK', 'Texniki istismar'], ['BAS-MUHENDISI', ''],
    ['PROFESSOR-KIMYA-ELMLERI-DOKTORU', ''], ['DOKTORANTMUELLIM', 'Senaye muhendisliyi ve davamli iqtisadiyyat'],
    ['MBA-PROQRAM-MENECERI', ''], ['MUELLIM', 'MBA'], ['HAZIRLIQ-MUDIRI', ''], ['ECNEBI-DILLER-MUELLIMI', ''],
    ['KOMPUTER-ELMLERI', 'Dosent'], ['INFORMASIYA-TEXNOLOGIYALARI', 'IT sobesi'], ['IT', 'It'],
    ['AKKREDITASIYA-VE-MONITORINQ', 'Keyfiyyetin Teminati Sobesi'], ['BINA-NEZARETCISI', 'Teserrufat'],
    ['XADIME', 'Teserrufat'], ['QIDA-TEHLILI-UZRE-TEXNIK', ''], ['MUHAFIZE', 'Muhafize'],
  ]) assert.equal(telebedir(sobe, vezife), false, `${vezife} | ${sobe}`);
});

test('qayda: yiyəlik şəkilçisi və geniş ixtisas siyahısı (kamera ilə eyni)', () => {
  assert.equal(telebedir('Muelliminki', 'REKTORUNKI'), true, 'REKTORUNKI');
  assert.equal(telebedir('Senaye iqtisadiyyati', 'SENAYENIN-TESKILI-VE-IDARE-OLUNMASI'), true, 'SENAYENIN-TESKILI-VE-IDARE-OLUNMASI');
  assert.equal(telebedir('Ali', 'Kibertəhlükəsizlik'), true, 'Kibertəhlükəsizlik');
  assert.equal(telebedir('Ali', 'LOGISTIKA'), true, 'LOGISTIKA');
  assert.equal(telebedir('', 'PROCESS-AUTOMATION-ENGINEERING'), true, 'PROCESS-AUTOMATION-ENGINEERING');
  assert.equal(telebedir('Ali', 'SISTEMLER-MUHENDISLIYI'), true, 'SISTEMLER-MUHENDISLIYI');
  assert.equal(telebedir('Rehberlik', 'REKTOR'), false, 'REKTOR | Rehberlik');
  assert.equal(telebedir('', 'REKTORUN-REFERENTI'), false, 'REKTORUN-REFERENTI | ');
  assert.equal(telebedir('', 'MALIYYE-SOBESININ-MUDIRI'), false, 'MALIYYE-SOBESININ-MUDIRI | ');
  assert.equal(telebedir('', 'MARKETINQ-VE-SATLS-MUTEXESSISI'), false, 'MARKETINQ-VE-SATLS-MUTEXESSISI | ');
  assert.equal(telebedir('Logistika sobesi', 'LOGISTIKA'), false, 'LOGISTIKA | Logistika sobesi');
  assert.equal(telebedir('Teserrufat hissesi', 'AXSAM-NEZARETCISI'), false, 'AXSAM-NEZARETCISI | Teserrufat hissesi');
  assert.equal(telebedir('Ambar', 'AMBARDAR'), false, 'AMBARDAR | Ambar');
});

test('tanınan vəzifələr: əməkdaş görünür, ixtisas və naməlum yazılış HR-in yoxlamasını gözləyir', () => {
  for (const [v, s] of [['MUELLLIM', ''], ['TEN-DOS', ''], ['POFESSOR', ''], ['ASSITENT', ''], ['BAS-ELMI-ISCI', ''], ['TEDRIS-USTASI', ''],
    ['XADIME', ''], ['PROQRAMÇI', 'İKT ŞÖBƏSİ'], ['KOORDİNATOR', ''], ['AXSAM-NEZARETCISI', ''], ['MUHENDIS-MEXANIK', ''], ['BAS-MUHENDISI', ''],
    ['APARICI-MUHENDIS', ''], ['ELEKTRIK', ''], ['IT', 'It'], ['HELP-DESK', ''], ['AKKREDITASIYA-VE-MONITORINQ', 'Keyfiyyetin Teminati Sobesi'],
    ['QIDA-TEHLILI-UZRE-TEXNIK', ''], ['MÜHAFIZE', ''], ['DOKTORANTMUELLIM', ''], ['', ''], [null, null]]) {
    assert.equal(vezifeTaninir(s, v), true, `${v} | ${s}`);
    assert.equal(gizlenmelidir(s, v), false, `${v} | ${s}`);
  }
  for (const v of ['Neqliyyatda servis', 'Verilənlərin təhlili', 'Cihaz mühəndisi', 'NEQLIYYAT-MUHENDISI', 'ITT', 'IT', 'Data analitika',
    'Elektrik ve elektronika', 'Masinqayirma ve metallurgiya', 'Computer Science', 'Ümumi idarəetmə', 'Mühəndis fizikası', 'Ətraf mühitin mühafizəsi',
    'Radiotexnika mütəxəssisliyi']) {
    assert.equal(gizlenmelidir('Fazil', v), true, v);
  }
});

test('təmizləmə: qrafiki, kadr qeydi və şəkil linki olan tələbə də silinir', () => {
  const db = bazaAc(':memory:');
  db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, vezife, yaradilib, yenilenib)
    VALUES ('t', 'Tural', 'Qasımov', 'D', 'KOMP-ELMLERI', '', '')`).run();
  qrafikYaz(db, { emekdasId: 't', bas: '2026-11-01', baslama: '09:00', bitme: '13:00', menbe: 'el', kim: 'hr' });
  db.prepare("INSERT INTO kadr_melumati (emekdas_id, sira, yuklenib) VALUES ('t', 0, '')").run();
  db.prepare("INSERT INTO kadr_esleme (sexs_acar, emekdas_id, kim, yaradilib) VALUES ('x', 't', 'hr', '')").run();
  db.prepare("INSERT INTO emekdas_menbe (emekdas_id, menbe) VALUES ('t', '192.0.2.77')").run();
  linkYarat(db, 't', 'hr');
  assert.deepEqual(telebeleriSil(db, telebeleriTap(db).map((e) => e.id)), { emekdas: 1, hadise: 0 });
  for (const c of ['emekdaslar', 'emekdas_qrafik', 'kadr_melumati', 'kadr_esleme', 'sekil_linkleri', 'emekdas_menbe']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${c}`).get().n, 0, c);
  }
  db.close();
});

test('təmizləmə: tələbənin adı silinir, keçidləri adsız tələbə keçidi olur, əməkdaşa toxunulmur', () => {
  const db = bazaAc(':memory:');
  const emekdas = db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, vezife, aktiv, yaradilib, yenilenib)
    VALUES (?, ?, ?, ?, ?, ?, '2026-10-01', '2026-10-01')`);
  emekdas.run('ali', 'Əli', 'Vəliyev', 'Kibertəhlükəsizlik', 'Dosent', 1);
  emekdas.run('nigar', 'Nigar', 'Həsənova', '5226a', 'MEXANIKA-MUHENDISLIYI', 0);
  emekdas.run('tural', 'Tural', 'Qasımov', 'ITT', 'STUDENT', 1);
  const hadise = db.prepare(`INSERT INTO hadiseler (id, tarix, saat, kamera, istiqamet, kateqoriya, emekdas_id, oxsarliq, alindi)
    VALUES (?, '2026-10-30', ?, 'T1', 'giris', 'emekdas', ?, 0.6, '2026-10-30')`);
  hadise.run('h1', '09:00:00', 'ali');
  hadise.run('h2', '09:01:00', 'nigar');
  hadise.run('h3', '09:02:00', 'nigar');
  hadise.run('h4', '09:03:00', 'tural');

  const tapilan = telebeleriTap(db);
  assert.deepEqual(tapilan.map((e) => [e.id, e.hadise]).sort(), [['nigar', 2], ['tural', 1]]);
  assert.deepEqual(telebeleriSil(db, tapilan.map((e) => e.id)), { emekdas: 2, hadise: 3 });

  assert.deepEqual(db.prepare('SELECT id FROM emekdaslar').all().map((e) => e.id), ['ali']);
  const h = db.prepare('SELECT id, kateqoriya, emekdas_id, oxsarliq FROM hadiseler ORDER BY id').all().map((x) => ({ ...x }));
  assert.deepEqual(h, [
    { id: 'h1', kateqoriya: 'emekdas', emekdas_id: 'ali', oxsarliq: 0.6 },
    { id: 'h2', kateqoriya: 'telebe', emekdas_id: null, oxsarliq: null },
    { id: 'h3', kateqoriya: 'telebe', emekdas_id: null, oxsarliq: null },
    { id: 'h4', kateqoriya: 'telebe', emekdas_id: null, oxsarliq: null },
  ]);
  assert.deepEqual(telebeleriTap(db), []);
  db.close();
});

test('paneldən əlavə olunan kadr tələbə kimi tapılmır (vəzifədə rəqəm olsa da)', () => {
  const db = bazaAc(':memory:');
  db.prepare(`INSERT INTO emekdaslar (id, ad, soyad, sobe, vezife, menbe, axtaris, yaradilib, yenilenib)
    VALUES ('el-0000000000aa', 'Tural', 'Nəbiyev', 'Energetika', '1-ci dərəcəli mühəndis', 'el', '', '2026-01-01', '2026-01-01')`).run();
  assert.deepEqual(telebeleriTap(db), []);
});
