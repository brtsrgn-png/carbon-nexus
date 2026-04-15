---
description: Uygulamayı publish et - versiyonlu build oluşturur
---

Bu iş akışı "Uygulamayı publish et" dendiğinde otomatik olarak çalışır.
Script, `package.json` içindeki versiyonu otomatik artırır, projeyi derler (build) ve çıktıyı `publish/vX.X.X` klasörüne kaydeder. Son 3 sürüm korunur, eskileri silinir.

// turbo-all

1. Publish betiğini çalıştır
```bash
npm run publish-app
```
