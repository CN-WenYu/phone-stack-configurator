# 手机堆叠支架配置器

给 3D 打印手机支架选款、调尺寸、看装配效果，并导出可切片的 STL。每层放一部手机，四角用独立平打的弹性销叠接。可选长边取机、短边全收纳和短边外悬三种款式。

[下载项目 ZIP](https://github.com/CN-WenYu/phone-stack-configurator/archive/refs/heads/main.zip) · [下载默认模型](#默认模型) · [修改源码](#修改源码)

![横向取机款的离线三维预览，展示三层堆叠和六边形蜂窝托盘](docs/preview.png)

## 快速开始

1. 下载并解压项目 ZIP，用支持 **WebGL 2** 的现代浏览器打开 `index.html`。页面内置三维运行库和模型数据，可离线使用。
2. 选择款式和镂空样式。六边形蜂窝、菱形和三角形均支持 **35%–60%** 的镂空率设置，每档相差 5 个百分点。
3. 输入以毫米为单位的**单层外尺寸**，点击「应用尺寸」。高度按托盘本体计，页面会同时显示内部净尺寸或承托范围。调整尺寸时保留卡销、插孔和托板厚度。
4. 首次试装保留「卡销配合」默认值。点击「导出单层托盘 STL」和「导出平打卡销 STL」，用 Bambu Studio 或其他切片软件打开。每加一个叠接接口，打印 **4 个卡销**。顶层柱顶可以留空。
5. 在「装配与取放」查看当前款式的整机步骤。先压入两组卡销并扣合三层托盘，再沿取机口滑入、取出手机。在「卡销细节」可旋转卡销，或点「下端受压」「上端受压」「提起」查看弹臂弯曲。放大图中的虚线表示未受压时的轮廓。

左右围挡朝向手机的内侧面与立柱内侧面齐平。充电缺口净宽 **18 mm**。横向款充电时将手机接口对准侧面缺口，试装时以插头外壳的实测宽度为准。

量手机时，把保护壳和镜头凸起计入外尺寸，用实测值对照页面显示的净尺寸。页面内的示例为 **157 × 77 × 16 mm**，厚度是预览用的示例值。

默认净空参考不同尺寸的直板手机。小米 17 和 iPhone 17 的裸机约为 150 × 72 mm，Galaxy A56 5G、REDMI Note 15 Pro 5G 和 iPhone 17 Pro Max 的裸机长约 162–164 mm、宽约 77–78 mm。带壳尺寸请以实测为准。[小米 17](https://www.mi.com/global/product/xiaomi-17/specs/) · [iPhone 17](https://support.apple.com/en-us/125089) · [Galaxy A56 5G](https://www.samsung.com/uk/smartphones/galaxy-a/galaxy-a56-5g-awesome-graphite-256gb-sm-a566bzkceub/) · [REDMI Note 15 Pro 5G](https://www.mi.com/global/product/redmi-note-15-pro-5g/specs/) · [iPhone 17 Pro Max](https://support.apple.com/en-us/125091)

## 默认模型

以下文件使用六边形蜂窝和 50% 镂空率。表中尺寸为托盘的**长 × 宽 × 高**，单位为毫米。每份 3MF 带一层托盘和 4 个已平放的卡销。使用 STL 时需另下载卡销。[卡销 STL](models/phone-stack-pin.stl)

| 款式 | 单层外尺寸 | 内部净尺寸或承托范围 | 下载 |
| --- | --- | --- | --- |
| 横向取机（长边开口） | 183 × 86 × 22.2 | 165 × 82 × 19 | [3MF](models/phone-stack-long-edge.3mf) · [STL](models/phone-stack-long-edge.stl) |
| 侧向全收纳（短边开口） | 169 × 100 × 22.2 | 165 × 82 × 19 | [3MF](models/phone-stack-short-edge.3mf) · [STL](models/phone-stack-short-edge.stl) |
| 侧向外悬（短边开口） | 108.667 × 100 × 22.2 | 104.667 × 82 × 19（承托范围） | [3MF](models/phone-stack-short-overhang.3mf) · [STL](models/phone-stack-short-overhang.stl) |

## 切片与试装

- 导入 3MF 后选择实际的打印机、喷嘴和材料。卡销用大平面贴打印板，弹臂的长度方向平行于打印板。三种默认款和试装件均用 Bambu Studio 的 P2S、0.4 mm 喷嘴、0.20 mm 层高和 PLA 配置验证了无支撑切片。
- 先打单角样件。卡销上下镜像，全长 15.60 mm。任选一端压入柱顶孔，越过窄口后应回弹，露出约 7.8 mm。再将另一件直压扣上。拆开时卡销可能留在任一层。检查弹臂及柱座是否开裂。[单角试装 3MF](models/phone-stack-corner-trial.3mf)
- 单角通过后再打保留默认横向款柱距的四角框。装入 4 个卡销，检查上框能否一次落位、四角端面是否贴合，以及反复拆装后是否松动。简化框用于试装。侧向外悬款另用自己的手机确认承托和取放稳定性。[四角试装 3MF](models/phone-stack-frame-trial.3mf)
- 演示按孔型和弹臂尺寸近似计算弯曲。实际插拔力、回弹和耐用性需要用所选材料试印确认。
- 本版上下孔的窄口均为 5.92 × 3.50 mm。两端孔深均为 7.95 mm，居中时销尖各留 0.15 mm。旧版非对称插孔与本版销头轮廓不同。试装请使用同版托盘和卡销。

### 调整卡销配合

![左侧为带梯形凸台的默认卡销，右侧为入座后的纵剖面](docs/pin-fit.png)

中段两侧的等腰梯形凸台跨过接缝，在上下窄口内定位。网页修改参数后，模型、装拆演示和卡销 STL 同步变化，孔位不变。下载的 3MF 和独立 STL 文件使用默认中档。

| 单侧名义尺寸（mm） | 可选值 | 试装时如何调 |
| --- | --- | --- |
| 中段左右间隙 | 0.10、**0.15**、0.20 | 横向晃动就减小，压不到底就增大 |
| 两端倒钩咬合量 | 0.30、**0.34**、0.38 | 轻拉脱出就增大，插拔费力就减小 |

咬合量是倒钩单侧超出窄口的距离。两端同步调整，默认销头宽 6.60 mm。厚度方向单侧间隙固定为 0.15 mm。保持材料、方向和切片参数一致，每次只调一项。先确认两层贴合，再反复插拔检查晃动和回弹。出现发白、裂纹或无法回弹时停止试装。

## 修改源码

| 文件 | 用途 |
| --- | --- |
| [src/preview.html](src/preview.html) | 页面结构、样式和预设网格数据 |
| [src/preview.js](src/preview.js) | 三维交互、尺寸调整和 STL 导出 |
| [src/studio.js](src/studio.js) | 白模预览和装配演示的布光、投影与接触阴影 |
| [src/pin-flex.js](src/pin-flex.js) | 剖面和整机演示共用的弹臂弯曲计算 |
| [src/pin-preview.js](src/pin-preview.js) | 卡销三维查看和装拆剖面演示 |
| [src/stack-demo.js](src/stack-demo.js) | 三层装配与手机取放演示 |
| [src/phone_stack.py](src/phone_stack.py) · [src/stack_locks.py](src/stack_locks.py) | 支架、卡扣、默认模型和预设网格的生成逻辑 |
| [build_preview.py](build_preview.py) | 构建可直接离线打开的 `index.html` |

调整页面或交互后，在项目根目录运行 `python build_preview.py`。重新生成模型时，使用 Python 3.10 或更新版本并运行：

```sh
python -m pip install -r requirements.txt
python src/phone_stack.py --preview src/preview.html
python build_preview.py
```

在 macOS 或 Linux 上也可用 `python3`，Windows 上可用 `py`。模型生成命令会更新 `models/` 中的 3MF、STL 以及页面的预设网格。运行 `python src/phone_stack.py --help` 可查看导出参数。

装拆剖面参考了 Anatomy 的交互示例，版本为上游提交 [`1482e84`](https://github.com/wheresryan22/anatomy/tree/1482e8469b0a9e0d8cc18ea2740a01423d29ae80)。

## 许可证

项目采用 MIT 许可证。内置的 Three.js 0.180.0 和同版本 OrbitControls 保留其 MIT 许可。[项目许可证](LICENSE) · [Three.js 许可证](vendor/three-LICENSE.txt)
