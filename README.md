# Порох и Знамёна

Стратегия в реальном времени для Android в духе эпохи пик и мушкетов (XVII век): добыча ресурсов, застройка поселения, большие армии и битвы с компьютерным противником. Все названия, графика и карта свои: графика рисуется кодом, без сторонних картинок.

## Как получить APK

Каждый пуш в `main` запускает GitHub Actions (вкладка **Actions**, «Сборка APK»). Готовый файл `PowderAndBanners.apk` появляется в разделе **Releases** репозитория. Скачайте его на телефон и установите (Android 8.0 и новее, нужно разрешить установку из этого источника).

Сборки подписаны одним ключом (`app/powder.keystore`), поэтому новая версия ставится поверх старой без удаления.

Собрать вручную (нужен Android SDK 35 и JDK 17):

```
./gradlew assembleRelease
```

## Как играть

- **Цель:** разрушить все здания и войска противника (красные).
- **Выбор:** тап по своему отряду или зданию; двойной тап — все такие же на экране; задержите палец и ведите — рамка выделения (или кнопка «Рамка»).
- **Приказы:** тап по земле — идти строем, по врагу — атаковать, по лесу, шахте или ферме — добывать (крестьяне). «Натиск» — идти и бить всех по пути.
- **Камера:** одним пальцем — двигать, двумя — масштаб, тап по мини-карте — перейти.
- Здание с выбранным обучением: тап по карте ставит точку сбора; тап по лесу или шахте — новые крестьяне сразу идут работать.

### Кампания «Знамёна над рекой»

Кнопка «Кампания» в меню открывает пять миссий. Следующая открывается после победы в предыдущей.

1. **Новый лагерь** — построить ферму, два дома и казарму, довести войско до 10 солдат.
2. **Застава на тракте** — продержаться 10 минут и не потерять ратушу.
3. **Казна короны** — накопить 1500 золота за 18 минут.
4. **Осада крепости** — разрушить вражескую ратушу.
5. **Генеральное сражение** — уничтожить противника.

### Ресурсы и здания

| Здание | Цена | Что даёт |
|---|---|---|
| Ратуша | 🌲300 ⛰️200 | крестьяне, приём добычи, +15 населения, стреляет |
| Ратуша | [Rauma Town Hall](https://sketchfab.com/3d-models/rauma-town-hall-e2c47838ebde464bbcea521c0ff5ce9e) | Karumaki |
| Дом | [Half-timbered House](https://sketchfab.com/3d-models/half-timbered-house-5fe4f1fd877f4ebd884c1c0248b28e20) | Kovonic |
| Склад | [Old European House](https://sketchfab.com/3d-models/old-european-house-game-ready-ec96a821b1f142869b39b327698b68a5) | Valkirin1 |
| Казарма | [Viking town Hall](https://sketchfab.com/3d-models/viking-town-hall-2b2a4053721c4afe9651662f449587e7) | Bucks (Its_Bucks) |
| Конюшня | [Old Wooden Barn (House 4)](https://sketchfab.com/3d-models/old-wooden-barn-house-4-3366ee69c2dd4908a99f386e07faa1d6) | Blenderust (narighillya) |
| Литейная | [Old Smithy](https://sketchfab.com/3d-models/old-smithy-6e8297ae714547448cc6f7da8acbb247) | lucasprs51450 |
| Арсенал | [Medieval house, Generic Textures](https://sketchfab.com/3d-models/medieval-house-generic-textures-game-ready-3eb9e3b600264e2f99100fc43619497e) | by__Rx |
| Академия | [Low Poly Medieval Gothic Church](https://sketchfab.com/3d-models/low-poly-medieval-gothic-church-b5eaf6f238b1490a80c682ed238a7230) | AlexFerrart3D |
| Ферма | 🌲80 | еда, до 6 крестьян |
| Склад | 🌲100 | приём добычи ближе к лесу и шахтам |
| Казарма | 🌲150 ⛰️50 | пикинёры, мушкетёры |
| Конюшня | 🌲200 ⛰️50 💰50 | рейтары |
| Литейня | 🌲200 ⛰️150 💰100 | пушки |
| Башня | 🌲50 ⛰️150 | стреляет по врагам |

### Войска

- **Пикинёр** — дешёвый и стойкий, наносит коннице втрое больше урона.
- **Мушкетёр** — бьёт издалека и сильно, но долго перезаряжается.
- **Рейтар** — быстрая конница, хороша против стрелков и пушек.
- **Пушка** — бьёт по площади, разрушает здания.

## Устройство

Игра — нативное Android-приложение на **Kotlin**, без WebView и JavaScript.

- `app/src/main/kotlin/ru/argeda/powder/`
  - `Data.kt` — юниты, здания, цены, уровни сложности, шум для карты.
  - `Ents.kt`, `Game.kt` — мир и вся логика: генерация карты, поиск пути (поля расстояний), бой, крестьяне, ИИ, приказы.
    Не зависит от Android, поэтому её можно гонять без экрана (ИИ против ИИ).
  - `GameView.kt` — поле боя на Canvas: местность кусками, спрайты, туман войны, эффекты, мини-карта, жесты пальцами.
  - `MainActivity.kt` — меню, верхняя полоса, нижняя панель, кнопки, пауза, итоги боя.
  - `Sprites.kt` — атласы спрайтов из `assets/sprites/`; `Sfx.kt` — звуки, синтезируются при запуске.
- `web/` — прежняя браузерная версия на JavaScript (HTML5 Canvas), откройте `web/index.html`. В APK она не входит.
- CI ставит свежий APK на эмулятор и снимает экраны (артефакт `screens`).

## Авторы графики

3D-модели персонажей, зданий, деревьев и камней — паки **KayKit: Adventurers Character Pack 1.0** и **KayKit: Medieval Hexagon Pack 1.0**
автора Kay Lousberg (www.kaylousberg.com), лицензия **CC0** (общественное достояние). Персонажи переодеты под XVII век:
пики, мушкеты, треуголки, кони и пушки смоделированы отдельно (`tools/sprites/models.js`). Спрайты отрендерены из 3D —
см. `tools/sprites/README.md`.

Модели со Sketchfab, лицензия **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). Изменения: уменьшены,
текстуры собраны в атлас, добавлены цвета команд, седло и чепрак у коня. Список и ссылки — `tools/sprites/SKETCHFAB.md`.

| Что в игре | Модель | Автор |
|---|---|---|
| Солдаты (все пешие и всадники) | [European Soldier 17th Century](https://sketchfab.com/3d-models/european-soldier-17th-century-7fc4d303a8654908aa56711c6e3078d8) | HaiPham |
| Пушка | [Canon 17th Century](https://sketchfab.com/3d-models/canon-17th-century-5ce4c3b2ece04e6c960ce14dd12bb0fe) | iZnoGouD |
| Мортира | [Cannon Low-Poly](https://sketchfab.com/3d-models/cannon-low-poly-34bdf984f4424a87af5b9e44ffb31859) | derdaryen |
| Конь (рейтары, драгуны) | [Horse](https://sketchfab.com/3d-models/horse-6d0f9c1ce82f41048a282b6c47a50684) | MAXDESIGN-3D |
| Дом | [Medieval House Low Poly](https://sketchfab.com/3d-models/medieval-house-low-poly-dd992c6d1aee4b1186aaab296f5727fe) | SantyFrow |
| Башня | [Medieval Tower](https://sketchfab.com/3d-models/medieval-tower-6c821f2aae3b4e8db5d94c6f48fb568b) | Den (dfomenco) |
| Мельница на ферме | [Windmill](https://sketchfab.com/3d-models/windmill-92f751dab03e4a2792348a21b3673ec1) | KaramellGlass (BlueHour) |
| Скалы рудников и логова (форма) | [Rock Boulder 2 (game ready asset)](https://sketchfab.com/3d-models/rock-boulder-2-game-ready-asset-70fd18ec2a4a4d378d9d8c1ba878dcbc) | Aparicio Silva 3D |
| Ели | [Pine Tree [Game-ready]](https://sketchfab.com/3d-models/pine-tree-game-ready-dc3fbd9205cf4027a4455d1f415e0478) | Wenedi |
| Лиственные деревья | [Leaf Tree - PS1 Low Poly](https://sketchfab.com/3d-models/leaf-tree-ps1-low-poly-d799c08100974e1ba352fcd646cb0694) | Wersaus33 |
| Берёзы | [Birch Trees Pack, PS1 Low Poly](https://sketchfab.com/3d-models/birch-trees-pack-ps1-low-poly-5f9aa7c0a3cf4298a4cac9d4cea59643) | Vova Truestory (FlowOff) |

Текстуры каменной кладки, булыжника, поля, скал, досок, соломы и земли (`tools/sprites/tex/`) нарисованы нейросетью
и накладываются на стены, ворота, дворы зданий, ферму, рудники и логово в `tools/sprites/aitex.js`.
Крылья мельницы на ферме крутятся: модель фермы запечена в 16 кадров.
