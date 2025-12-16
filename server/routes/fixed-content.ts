/**
 * Fixed AKTA Recipe and SOP content - embedded directly for serverless compatibility
 * These are embedded as constants so they're always available in any environment
 */

export const FIXED_RECIPE_TEXT = `UNICORN 7.6.0 1(5)
User: aakbar 9/1/2025 5:41:27 PM +03:00
Method: AKTA System CIP
Text instructions
Main method:
0.00 Base: Volume, Any
0.00 Phase: Method Settings
0.00 Base: SameAsMain
0.00 Press_PIA112_Alarm: 2.00 {bar}, 0.00 {bar}, 1.80 {bar}, 0.00 
{bar}, 0.00 {bar}, Enabled
0.00 Press_PIA113_Alarm: 2.00 {bar}, 0.00 {bar}, 1.80 {bar}, 0.00 
{bar}, 0.00 {bar}, Enabled
0.00 Press_PIA111_Alarm: 2.00 {bar}, 0.00 {bar}, 1.80 {bar}, 0.00 
{bar}, 0.00 {bar}, Enabled
0.00 Air_Alarm: Disabled, Disabled
0.00 AirTrap: Inline
0.00 Filter: Bypass
0.00 Column: Bypass_Both
0.00 Gradient: 50.0 {%B}, 0.00 {base}
0.00 Flow: 1200.0 {l/hour}
0.00 Phase: Initial WFI Flush
0.00 Base: SameAsMain
0.00 Message: Ensure WFI Connected, Screen, No sound
0.00 Pause: Infinite {min}
0.00 InletA: InletA1
0.00 InletB: InletB1
0.00 Outlet: Outlet1
16.60 InletA: InletA2
16.60 InletB: InletB2
16.60 Outlet: Outlet2
33.20 InletA: InletA3
33.20 InletB: InletB3
33.20 Outlet: Outlet3
49.80 InletA: InletA4
49.80 InletB: InletB4
49.80 Outlet: Outlet4
66.40 InletA: InletA1
66.40 InletB: InletB5
66.40 Outlet: Outlet5
66.40 InletA: InletA2
83.00 InletB: InletB6
83.00 Outlet: Outlet6
100.00 End_Block
0.00 Phase: 0.5N NaOH Flush
0.00 Base: SameAsMain
0.00 Message: Ensure 0.5 N NaOH Connected, Screen, blaster.wav
0.00 Pause: Infinite {min}
UNICORN 7.6.0 2(5)
User: aakbar 9/1/2025 5:41:27 PM +03:00
Method: AKTA System CIP
0.00 InletA: InletA1
0.00 InletB: InletB1
0.00 Outlet: Outlet1
16.60 InletA: InletA2
16.60 InletB: InletB2
16.60 Outlet: Outlet2
33.20 InletA: InletA3
33.20 InletB: InletB3
33.20 Outlet: Outlet3
49.80 InletA: InletA4
49.80 InletB: InletB4
49.80 Outlet: Outlet4
66.40 InletA: InletA1
66.40 InletB: InletB5
66.40 Outlet: Outlet5
83.00 InletA: InletA2
83.00 InletB: InletB6
83.00 Outlet: Outlet6
100.00 End_Block
0.00 Phase: Hold
0.00 Base: Time, Any
0.00 Pause: 30.00 {min}
0.00 Phase: Final WFI flush
0.00 Base: SameAsMain
0.00 Message: Ensure WFI Connected, Screen, blaster.wav
0.00 Pause: Infinite {min}
0.00 InletA: InletA1
0.00 InletB: InletB1
0.00 Outlet: Outlet1
33.00 InletA: InletA2
33.00 InletB: InletB2
33.00 Outlet: Outlet2
66.00 InletA: InletA3
66.00 InletB: InletB3
66.00 Outlet: Outlet3
99.00 InletA: InletA4
99.00 InletB: InletB4
99.00 Outlet: Outlet4
132.00 InletA: InletA1
132.00 InletB: InletB5
132.00 Outlet: Outlet5
165.00 InletA: InletA2
165.00 InletB: InletB6
165.00 Outlet: Outlet6
UNICORN 7.6.0 3(5)
User: aakbar 9/1/2025 5:41:27 PM +03:00
Method: AKTA System CIP
200.00 End
Method duration
Base:Time
Unit:min
Main method:
0.00 Base: Volume, Any
0.00 Phase: Method Settings
0.00 Base: SameAsMain
0.00 Press_PIA112_Alarm: 2.00 {bar}, 0.00 {bar}, 1.80 {bar}, 0.00 
{bar}, 0.00 {bar}, Enabled
0.00 Press_PIA113_Alarm: 2.00 {bar}, 0.00 {bar}, 1.80 {bar}, 0.00 
{bar}, 0.00 {bar}, Enabled
0.00 Press_PIA111_Alarm: 2.00 {bar}, 0.00 {bar}, 1.80 {bar}, 0.00 
{bar}, 0.00 {bar}, Enabled
0.00 Air_Alarm: Disabled, Disabled
0.00 AirTrap: Inline
0.00 Filter: Bypass
0.00 Column: Bypass_Both
0.00 Gradient: 50.0 {%B}, 0.00 {base}
0.00 Flow: 1200.0 {l/hour}
0.00 Phase: Initial WFI Flush
0.00 Base: SameAsMain
0.00 Message: Ensure WFI Connected, Screen, No sound
0.00 Pause: Infinite {min}
0.00 InletA: InletA1
0.00 InletB: InletB1
0.00 Outlet: Outlet1
0.83 InletA: InletA2
0.83 InletB: InletB2
0.83 Outlet: Outlet2
1.66 InletA: InletA3
1.66 InletB: InletB3
1.66 Outlet: Outlet3
2.49 InletA: InletA4
2.49 InletB: InletB4
2.49 Outlet: Outlet4
3.32 InletA: InletA1
3.32 InletB: InletB5
3.32 Outlet: Outlet5
3.32 InletA: InletA2
4.15 InletB: InletB6
UNICORN 7.6.0 4(5)
User: aakbar 9/1/2025 5:41:27 PM +03:00
Method: AKTA System CIP
4.15 Outlet: Outlet6
5.00 End_Block
5.00 Phase: 0.5N NaOH Flush
5.00 Base: SameAsMain
5.00 Message: Ensure 0.5 N NaOH Connected, Screen, blaster.wav
5.00 Pause: Infinite {min}
5.00 InletA: InletA1
5.00 InletB: InletB1
5.00 Outlet: Outlet1
5.83 InletA: InletA2
5.83 InletB: InletB2
5.83 Outlet: Outlet2
6.66 InletA: InletA3
6.66 InletB: InletB3
6.66 Outlet: Outlet3
7.49 InletA: InletA4
7.49 InletB: InletB4
7.49 Outlet: Outlet4
8.32 InletA: InletA1
8.32 InletB: InletB5
8.32 Outlet: Outlet5
9.15 InletA: InletA2
9.15 InletB: InletB6
9.15 Outlet: Outlet6
10.00 End_Block
10.00 Phase: Hold
10.00 Base: Time, Any
10.00 Pause: 30.00 {min}
10.00 Phase: Final WFI flush
10.00 Base: SameAsMain
10.00 Message: Ensure WFI Connected, Screen, blaster.wav
10.00 Pause: Infinite {min}
10.00 InletA: InletA1
10.00 InletB: InletB1
10.00 Outlet: Outlet1
11.65 InletA: InletA2
11.65 InletB: InletB2
11.65 Outlet: Outlet2
13.30 InletA: InletA3
13.30 InletB: InletB3
13.30 Outlet: Outlet3
14.95 InletA: InletA4
14.95 InletB: InletB4
14.95 Outlet: Outlet4
UNICORN 7.6.0 5(5)
User: aakbar 9/1/2025 5:41:27 PM +03:00
Method: AKTA System CIP
16.60 InletA: InletA1
16.60 InletB: InletB5
16.60 Outlet: Outlet5
18.25 InletA: InletA2
18.25 InletB: InletB6
18.25 Outlet: Outlet6
20.00 End
Total Volume (approximately):400.00 l
Total Time (approximately):20.00 min
Fraction collector
Frac name: 18 & 30mm Tubes
Fractionation order: SerpentineRow
Last tube address: J.1
Last tube address: X.8
Method information
Properties:
Method name: AKTA System CIP
Method created by: mguven
Date of creation: 8/27/2025 9:07:47 AM +03:00
Created for system: 11-70-A2
Date of last modification: 8/25/2025 2:22:18 PM +03:00
Method last modified by: asahin
Strategy name: 29712345_AA_W240
Start protocol
Method Items to display at method start:
Result Name And Location
Result name and location
Result folder name: /DefaultHome
Result name: AKTA System CIP (Type: Method name) without unique identifier`;

export const FIXED_SOP_TEXT = `AbdiBio SOP DS Üretim Prosedürleri
DOKÜMAN ADI
Document Name
DS Üretiminde Kromatografi Sisteminin Çalışması ve Temizlenmesi
Operation and Cleaning of Chromatography System in DS Production
DOKÜMAN NO / 
REV.NO
Document Number / 
Rev.No
BMÜP-010 / 4
SAYFA NO/TOPLAM 
SAYFA NO
Page no/Total Page no
Sayfa 1 / 17
YÜRÜRLÜK TARİHİ
Effective Date 25.12.2024 GEÇERLİLİK TARİHİ
Expiry Date 25.12.2027
QMex | Doküman Yönetimi / QMex Document Management SOP no : BKG.047 F002/00
25.12.2024 13:03:28, Nazmiye Gayenur HUT
current_info], rrent_info], 
ELEKTRONİK DAĞITIM LİSTESİ
Electronic Distribution List
Yönetim Kurulu\\CEO Bölümü\\AbdiBio Grup Başkanlığı\\AbdiBio Operasyon 
Direktörlüğü\\AbdiBio Drug Substance\\AbdiBio Drug Substance,Yönetim 
Kurulu\\CEO Bölümü\\AbdiBio Grup Başkanlığı\\AbdiBio Grup Başkanlığı\\AbdiBio
Kalite Güvence,Yönetim Kurulu\\CEO Bölümü\\AbdiBio Grup Başkanlığı
YERİNE GEÇTİĞİ DOKÜMANLAR
Superseded Documents N/A
GÖRÜŞ ALINANLAR
Commented by CEMREHAN FEDACI,AYSUN ÇAKIRLAR,HAKAN ÇAKIROĞLU
BASILI KOPYA DAĞITIM LİSTESİ
Hard Copy
 -
HAZIRLAYAN
Prepared by
GÖREV
Job Description
E-ONAY TARİH/SAAT
E-Approval Date/Time
Sriram ANBUCHELVAN AbdiBio Drug Substance Downstream Üretim 
Uzmanı 08.12.2024 19:06:41
KONTROL EDEN
Controlled by
GÖREV
Job Description
E-ONAY TARİH/SAAT
E-Approval Date/Time
 Burcu PINAR AbdiBio Validasyon Yöneticisi 16.12.2024 16:04:16
 Utku YILDIRIM AbdiBio Kalite Güvence Uzmanı 17.12.2024 08:06:25
 Almila YENER AbdiBio Üretim Kalite Hizmetleri Mühendisi 17.12.2024 09:08:00
AbdiBio KALİTE GÜVENCE 
DOKÜMAN KONTROL
AbdiBio Quality Assurance Document 
Controlled by
GÖREV
Job Description
E-ONAY TARİH/SAAT
E-Approval Date/Time
Fikriye SALMAN AbdiBio Kalite Güvence Uzman Teknisyeni 17.12.2024 09:55:26
ONAYLAYAN
Controlled by
GÖREV
Job Description
E-ONAY TARİH/SAAT
E-Approval Date/Time
Lakshmana Kumar ARLAGADDA AbdiBio Üretim Müdürü 17.12.2024 10:44:46
Gozde TURKAY AbdiBio Kalite Güvence Yöneticisi 17.12.2024 20:44:54
Yürürlükte
1. AMAÇ / PURPOSE
Bu prosedürün amacı, Abdi İbrahim İlaç San. Tic. A.Ş. Biyoteknolojik Ürünler Üretim Tesisi (AbdiBio), DS 
üretiminde kromatografi sisteminin operasyonunu ve temizliğini tanımlamaktır.
The purpose of this procedure is to define the operation and cleaning of chromatography system in Abdi İbrahim İlaç
San. ve Tic. A.Ş. Biotechnological Products Production Site (AbdiBio), DS production.
6.3.7 Sistem CIP ve Saklama / CIP and Storage of the System
• Yerinde temizlik işleminden önce pH probunu çıkarın ve pH akış hücresini kör tapa ile kapatın. Ayrıca
sistemin CIP operasyonunun uygun bir şekilde gerçekleşebilmesi için gerekli olan tüm pompa giriş ve 
çıkışlarına CIP manifoldlarını bağlayın.
• pH problarını kullanılmadığında WFI ile temizleyin, kurulayın ve 3M KCl çözeltisi içinde saklayın.
• Sistem CIP işlemi için Form-1'de verilen talimatları izleyin ve detayları kaydedin.
• Cihaz CIP işlemi için 0.5 N NaOH solüsyonu durulama işlemi için ise WFI kullanın.
• İşleme başlamadan önce WFI ve NaOH torbalarını içeren torbaları birbirine T bağlantı ile bağlayın, bu 
T bağlantıyı ise kromatografi cihazının A ve B pompalarına ait inletlerin manifoldlarını birbirine 
bağlayan ayrı T bağlantı ile birleştirin.
• Bağlantıların tamamlanmasının ardından temizlik işlemleri için gerekli spesifikasyonları belirten Tablo 2'i referans alarak işlemleri gerçekleştirin.
Tablo / Table 2: AKTA Chromatography Devices Cleaning Methods
AKTA Process 1"–1–2 (11-70-A1 & 11-70-A2), 316 SS:
- Flow Rate: 1200 L/h
- Initial WFI Rinse Volume: 100 L
- 0.5 N NaOH Rinse Volume: 100 L
- NaOH Hold: 30 Minutes
- Final WFI Rinse Volume: 200 L or until reach WFI cond. limits
• Kromatografi sistem hatlarının şartlanmasının ardından, ilgili cihaz özelliklerini göz önünde bulundurarak akışı gerçekleştirin; iletkenlik değeri 80 – 130 mS/cm değer aralığına ulaştığından emin olun.
• İnkübasyon süresinin dolmasının ardından WFI torbasının klempini açın ve uygun bir akış hızı ile iletkenlik değeri WFI limitlerine ulaşıncaya kadar (≤1.3 µS) WFI akışı gerçekleştirin.
7. REFERANSLAR / REFERENCES
9. REVİZYON DETAYLARI / REVISION DETAILS
- 08/12/2024: Annex reclassified; storage clarification.`;
