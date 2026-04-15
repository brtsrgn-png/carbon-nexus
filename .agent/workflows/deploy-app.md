---
description: Uygulamayı deploy et - GitHub'a push eder, Netlify otomatik deploy tetiklenir
---

Bu iş akışı "Uygulamayı deploy et" dendiğinde otomatik olarak çalışır.
Versiyonu artırır, değişiklikleri commit'ler ve GitHub'a push eder. Netlify, GitHub'daki değişiklikleri algılayıp otomatik deploy yapar.

// turbo-all

1. Tüm değişiklikleri stage'e ekle
```bash
git add -A
```

2. Versiyon numarasını artır
```bash
npm --no-git-tag-version version patch
```

3. Versiyon numarasını oku ve commit oluştur
```bash
VERSION=$(node -p "require('./package.json').version") && git add -A && git commit -m "v${VERSION} - Deploy"
```

4. GitHub'a push et
```bash
git push origin main
```
