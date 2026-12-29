# LoL Asistan

League of Legends istemcisine bağlanan, Türkçe bir Windows yardımcısı. Sihirdar Vadisi maçları için çalışır.

**[Kurulum dosyasını indir](https://github.com/emirhangungormez/lol-asistan/releases/latest/download/LoL-Asistan-Kurulum.exe)** (Windows 10 / 11, 64 bit)

## Ne yapar

- Şampiyon seçiminde koridor rakibine göre counter ve yasaklama önerir.
- Rünleri, sihirdar büyülerini ve mağaza setini istemciye yazar. Her biri Ayarlar'dan kapatılabilir.
- Oyun içinde seçilebilir build'ler gösterir: en çok kullanılan, bu maça göre, en çok hasar, en çok kazanan, dayanıklı.
- Koridor rakibinle skor ve altın farkını gösterir.
- Maç geçmişinden profil istatistikleri çıkarır.

## Kurulum

1. Kurulum dosyasını indirip aç. Uygulama ücretli bir imza taşımadığı için Windows uyarı verebilir: "Ek bilgi", sonra "Yine de çalıştır".
2. LoL istemcisini aç, asistan kendisi bağlanır.
3. Paneller oyunun üstünde görünmezse oyunun görüntü ayarından "Kenarlıksız" modu seç.

## Güncelleme

Uygulama yeni sürümü bu sayfadan kendisi indirir. Pencere açıksa üstte "Güncelle" düğmesi çıkar; arka planda bekliyorsa kendiliğinden kurulur. Maç ya da şampiyon seçimi sırasında yeniden başlamaz.

## Veriler

- Şampiyon istatistikleri OP.GG'den, eşya ve rün bilgileri Riot Data Dragon'dan gelir.
- Maç geçmişin ve ayarların yalnızca kendi bilgisayarında durur.
- "En çok hasar" build'i bir tahmindir; oyuncuların o şampiyonda gerçekten aldığı eşyalardan hesaplanır.

## Geliştirme

```
npm install
npm start          # çalıştır
npm test           # testler
npm run paketle    # kurulum dosyası üret (dist/kurulum)
npm run yayinla    # yeni sürüm yayınla (önce package.json içindeki sürümü artır)
```

LoL Asistan isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc. OP.GG ile bağlantısı yoktur.
