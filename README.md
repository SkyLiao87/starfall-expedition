# Starfall Expedition · 星骸远征

A 3D mech action roguelite for desktop and mobile browsers. Launch from the Ark, rescue pilots, recover boss armaments, and take your squad into deeper sectors.

![English title screen featuring Weissritter](docs/images/ark-title.jpg)

## Play locally

Clone the repository with a GitHub account that has access. Serve the checkout over HTTP so the browser can load its JavaScript modules and 3D assets.

```sh
git clone https://github.com/SkyLiao87/starfall-expedition.git
cd starfall-expedition
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [Starfall Expedition](http://127.0.0.1:4173/mecha/), choose **Start Expedition**, then **Launch Sortie** in the hangar. Use a browser with WebGL and hardware acceleration. On a phone or tablet, landscape gives you a wider view of the battlefield.

### Language and saves

The game starts in **English**. Choose **中文** on the title screen, on the Ark, or in the combat pause menu. Choose **English** to switch back. The game remembers your choice after refreshing. Progress is stored in your browser for the current site address, and both languages use the same save.

### Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys | Left joystick |
| Walk on the ground | Hold C | Tap **Ground** |
| Rotate the camera | Drag with the middle mouse button | Drag an empty area of the battlefield |
| Dodge | Space or Shift | **Dodge** button |
| Jump | J | **Jump** button |
| Frame skill | E or left click | **Frame Skill** button |
| Pilot ultimate | Q or right click | **Pilot Skill** button |
| Sector map and pause | M and Esc | **Sector Map** and **Pause** buttons |

Weapons fire automatically. Aim your movement around ground telegraphs, dodge when a warning locks, and counter when a boss is recovering.

## How an expedition works

- Defeat route guardians to open adjacent sectors. Each ring outward raises the difficulty layer. Prism Archive and Broken Rail Port each have a pair of bosses with distinct attack cues and counter windows.
- Reach a Return Gate to bring recovered pilots, shards, and boss armaments aboard the Ark. Use the Workshop for crafting and upgrades, and assign pilots and frames on the Ark.
- Contracts such as Black Box Recovery and Dr. Gu's rescue are optional. Select an auto-route action when you want guidance to the objective.
- In **Hangar → Frame Collection**, rotate the models, inspect individual parts, and compare assembled frames with their concept artwork.

## Latest update · December 2, 2026

- English is the default across the game's menus, missions, workshop, HUD, boss warnings, and collection. The language switch also works during a paused expedition.
- Weissritter's two lower-wing spurs were pitched down another 8° at their exposed ends. The narrow profile was retained. The updated model was checked in 63 sampled animation poses and viewed from the front, side, and concept-art angle.

![Weissritter concept art and the assembled 3D frame from the front, side, and front quarter](docs/images/weissritter-comparison.jpg)

## Source and build

| Path | Contents |
| --- | --- |
| `mecha/index.html` | Game entry point |
| `mecha/engine.mjs` and `mecha/campaign.mjs` | Combat, progression, and save data |
| `mecha/language.mjs` and `mecha/english.mjs` | Language switching and English copy |
| `mecha/assets/` | Runtime models, textures, reference art, and audio |
| `mecha/tools/weissritter_refit.py` | Blender source script for the Weissritter model |

To build a standalone static site, make `esbuild` available on your PATH and run the following commands from the checkout.

```sh
node mecha/publish.cjs ./dist
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Open [the static build](http://127.0.0.1:4173/). The bundled site includes the game and its model collection. Three.js is distributed with [its license](mecha/vendor/THREE-LICENSE.txt).

## 中文速览

《星骸远征》是一款支持键鼠和触屏的 3D 机甲动作肉鸽。你可以从方舟出击、探索不同难度层、救援驾驶员、收集首领武装，再回工坊打造和强化机体。

- **启动游戏**　按上方命令开启本地服务，访问 [游戏入口](http://127.0.0.1:4173/mecha/)。
- **切换中文**　游戏默认英文，在标题、基地或战斗暂停页点「中文」。切换语言共用当前存档，刷新也会记住选择。
- **常用操作**　WASD 移动，空格闪避，J 跃起，E 或鼠标左键释放机体技，Q 或鼠标右键释放驾驶员大招。触屏用左摇杆移动，右侧按钮释放技能。
- **查看纯白骑士**　从「机库 → 机甲典藏」进入，切换正面、侧面和立绘斜前，或拆看四翼与翼铰。
