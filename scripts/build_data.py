# -*- coding: utf-8 -*-
"""Build the normalized 青花渡 dataset from the cached museum records.

The raw records were collected from:
  - The Metropolitan Museum of Art Collection API v1.1 (search) / v1 (objects)
  - Cleveland Museum of Art Open Access API

Run from the project root:
    python scripts/build_data.py
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data_raw"
OUT = ROOT / "data"
OUT.mkdir(exist_ok=True)
OBJECT_IMAGES = ROOT / "assets" / "objects"
OBJECT_THUMBS = OBJECT_IMAGES / "thumbs"
SOURCE_IMAGES = RAW / "source_images"
OBJECT_IMAGES.mkdir(parents=True, exist_ok=True)
OBJECT_THUMBS.mkdir(parents=True, exist_ok=True)

REGIONS = {
    "china": {"zh": "中国", "en": "China"},
    "japan": {"zh": "日本", "en": "Japan"},
    "korea": {"zh": "朝鲜半岛", "en": "Korean Peninsula"},
    "vietnam": {"zh": "越南", "en": "Vietnam"},
    "europe": {"zh": "欧洲", "en": "Europe"},
    "islamic": {"zh": "伊斯兰世界", "en": "Islamic World"},
}

MOTIFS = [
    {"key": "fish", "zh": "鱼", "en": "Fish", "family": "water", "description": "鱼纹常与水藻、莲荷同现；在中文语境里，“鱼”与“余”谐音，也常作为水族图式出现。这里的标签只根据标题或可见图像标出鱼的形象，不替每件器物指定具体寓意。"},
    {"key": "crab", "zh": "蟹", "en": "Crab", "family": "water", "description": "蟹纹在样本中很少，与鱼、水藻一起构成水族图式。稀有标签能反过来提醒我们：样本不是均匀覆盖所有纹样的。"},
    {"key": "lotus", "zh": "莲", "en": "Lotus", "family": "plant", "description": "莲纹以缠枝莲、莲池或莲瓣形式出现，既做边饰，也做中心图案。莲花在佛教与文人语境中都有丰富含义，但本项目只先做视觉标记，不把象征意义一概而论。"},
    {"key": "floral", "zh": "花卉", "en": "Floral", "family": "plant", "description": "花卉纹是范围最宽的标签，包含折枝、缠枝、团花与花瓣边饰。它连接了大部分器物，也暴露出宽标签的局限：越抽象，越容易遮蔽具体花种、笔法与市场差异。"},
    {"key": "chrysanthemum", "zh": "菊", "en": "Chrysanthemum", "family": "plant", "description": "菊瓣、菊纹在碗、盘与香炉上以不同形式出现。标签主要来自馆方标题中的“chrysanthemum”或清晰可见的菊瓣形制。"},
    {"key": "plum", "zh": "梅", "en": "Plum blossom", "family": "plant", "description": "梅枝、梅花与鸟的组合常出现在小件瓷器上。样本中只有极少数器物带此标签，适合用来检查标签的覆盖面。"},
    {"key": "fruit", "zh": "果实", "en": "Fruits & gourds", "family": "plant", "description": "石榴、瓜果、葫芦与葡萄都按“果实”工作标签处理；它们是植物性纹样，也常出现在吉祥图案中。"},
    {"key": "dragon", "zh": "龙", "en": "Dragon", "family": "animal", "description": "龙纹在元代以后的青花中十分常见，也被西亚陶工重新演绎。本项目把“可见龙形”与“具体王权或宗教含义”分开处理。"},
    {"key": "bird", "zh": "鸟", "en": "Bird", "family": "animal", "description": "雀、鹭、鹤、莺等不同鸟类都被归入这个较宽的工作标签。若要看更细的差异，需要回到器物标题与图像本身。"},
    {"key": "animal", "zh": "瑞兽", "en": "Animals", "family": "animal", "description": "鹿、马、猴、象、狮、蝙蝠等动物性形象合并在此。它是一个方便探索的入口，不是博物馆的动物分类。"},
    {"key": "landscape", "zh": "山水", "en": "Landscape", "family": "narrative", "description": "山水、树石、亭台与远景构图归于此类。山水画不是“自然照片”，而是一套观看与构图的传统。"},
    {"key": "figure", "zh": "人物", "en": "Figures", "family": "narrative", "description": "人物包括婴戏、高士、故事画中的人物与欧洲叙事中的角色。它们提示我们：青花也承载叙事。"},
    {"key": "cloudwave", "zh": "云水", "en": "Clouds & waves", "family": "environment", "description": "云纹、水波、水藻与水纹边界被合并在一个标签里。它既可以做背景，也可以做器物口沿、盘心的边框。"},
    {"key": "geometric", "zh": "几何边饰", "en": "Geometric ornament", "family": "order", "description": "回纹、菱格、放射线、分格与建筑式边饰归入此列。它们常承担组织画面的作用，而不仅是“装饰”。"},
    {"key": "inscription", "zh": "铭文", "en": "Inscription / mark", "family": "order", "description": "题诗、铭文、款识与东印度公司纹章等文字或标志性记号归入此列。它连接了器物、工匠、订单与收藏制度。"},
]

# Manual descriptive metadata. Official titles and dates stay verbatim in the data.
# region / titleZh / periodZh / countryZh / siteZh / typeGroup / motifs are project-side fields.
SELECTED = [
    # ----- China / The Met -----
    {"id": "met-39638", "region": "china", "titleZh": "青花鱼纹盘", "periodZh": "元，14 世纪中期", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "盘碟", "motifs": ["fish", "lotus", "cloudwave"]},
    {"id": "met-42491", "region": "china", "titleZh": "青花花卉纹多棱瓶", "periodZh": "元，14 世纪中期", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "met-42494", "region": "china", "titleZh": "青花莲纹高足碗", "periodZh": "元，14 世纪中期", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "碗杯", "motifs": ["lotus", "floral"]},
    {"id": "met-42495", "region": "china", "titleZh": "青花竹石瓜果纹花口盘", "periodZh": "元，14 世纪", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "盘碟", "motifs": ["fruit", "floral"]},
    {"id": "met-44745", "region": "china", "titleZh": "青花石榴缠枝莲菊瓣纹碗", "periodZh": "明，15 世纪初（宣德）", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "碗杯", "motifs": ["fruit", "lotus", "chrysanthemum", "floral"]},
    {"id": "met-64484", "region": "china", "titleZh": "青花婴戏图碗", "periodZh": "明，16 世纪中期（嘉靖）", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "碗杯", "motifs": ["figure", "floral"]},
    {"id": "met-52777", "region": "china", "titleZh": "青花周敦颐人物图瓶", "periodZh": "明，1587 年（万历）", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "瓶壶", "motifs": ["figure", "animal", "landscape"]},
    {"id": "met-629700", "region": "china", "titleZh": "青花鱼鸟兽纹提梁罐", "periodZh": "明，17 世纪初", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "罐", "motifs": ["fish", "bird", "animal", "cloudwave"]},
    {"id": "met-894293", "region": "china", "titleZh": "青花四马纹碗", "periodZh": "明，17 世纪初（天启）", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "碗杯", "motifs": ["animal"]},
    {"id": "met-48214", "region": "china", "titleZh": "青花蜂猴鹊鹿纹盘", "periodZh": "清，17 世纪末—18 世纪初", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "盘碟", "motifs": ["animal", "bird"]},
    {"id": "met-48262", "region": "china", "titleZh": "青花鱼蟹纹盘", "periodZh": "清，康熙，17 世纪末—18 世纪初", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "盘碟", "motifs": ["fish", "crab", "cloudwave"]},
    {"id": "met-48559", "region": "china", "titleZh": "青花葫芦蝙蝠纹葫芦瓶", "periodZh": "清，18 世纪初（康熙）", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "瓶壶", "motifs": ["fruit", "animal", "floral"]},
    # ----- China / Cleveland -----
    {"id": "cle-137198", "region": "china", "titleZh": "青花双狮头罐", "periodZh": "元，14 世纪", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "罐", "motifs": ["floral", "animal"]},
    {"id": "cle-318493", "region": "china", "titleZh": "青花人物图方瓶", "periodZh": "明末清初，17 世纪", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "瓶壶", "motifs": ["figure", "landscape", "floral"]},
    {"id": "cle-84460", "region": "china", "titleZh": "青花缠枝花卉纹瓜棱瓶", "periodZh": "清，康熙，17—18 世纪", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "cle-134790", "region": "china", "titleZh": "青花水藻纹碗", "periodZh": "明，正德，16 世纪初", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "碗杯", "motifs": ["cloudwave", "floral"]},
    {"id": "cle-370220", "region": "china", "titleZh": "青花山水诗文盘", "periodZh": "清，康熙，17—18 世纪", "countryZh": "中国", "siteZh": "", "typeGroup": "盘碟", "motifs": ["landscape", "inscription"]},
    {"id": "cle-140244", "region": "china", "titleZh": "青花缠枝花卉纹葫芦瓶", "periodZh": "清，雍正，18 世纪初", "countryZh": "中国", "siteZh": "景德镇", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "cle-160452", "region": "china", "titleZh": "青花花卉纹茶杯", "periodZh": "清，约 1690 年", "countryZh": "中国", "siteZh": "", "typeGroup": "碗杯", "motifs": ["floral"]},
    {"id": "cle-160453", "region": "china", "titleZh": "青花花卉纹茶碟", "periodZh": "清，约 1690 年", "countryZh": "中国", "siteZh": "", "typeGroup": "盘碟", "motifs": ["floral"]},
    {"id": "cle-120166", "region": "china", "titleZh": "青花人物图鼻烟壶", "periodZh": "清，康熙，17—18 世纪", "countryZh": "中国", "siteZh": "", "typeGroup": "瓶壶", "motifs": ["figure", "landscape"]},
    # ----- Japan -----
    {"id": "met-52239", "region": "japan", "titleZh": "青花梅雀纹小碟", "periodZh": "日本，江户，约 1640 年代", "countryZh": "日本", "siteZh": "有田", "typeGroup": "盘碟", "motifs": ["plum", "bird", "floral"]},
    {"id": "met-52228", "region": "japan", "titleZh": "青花鹭纹碗", "periodZh": "日本，江户，1639 年", "countryZh": "日本", "siteZh": "有田", "typeGroup": "碗杯", "motifs": ["bird", "cloudwave", "floral"]},
    {"id": "met-49294", "region": "japan", "titleZh": "青花荷兰东印度公司纹章盘", "periodZh": "日本，江户，约 1660 年", "countryZh": "日本", "siteZh": "有田", "typeGroup": "盘碟", "motifs": ["inscription", "floral"]},
    {"id": "cle-156280", "region": "japan", "titleZh": "青花花卉纹酒瓶", "periodZh": "日本，江户，17 世纪中后期", "countryZh": "日本", "siteZh": "有田", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "cle-145213", "region": "japan", "titleZh": "青花花卉纹银镶执壶", "periodZh": "日本，江户，约 1662—1676 年", "countryZh": "日本", "siteZh": "有田", "typeGroup": "瓶壶", "motifs": ["floral", "bird"]},
    {"id": "cle-142835", "region": "japan", "titleZh": "青花缠枝花卉纹药瓶", "periodZh": "日本，江户，1670 年代", "countryZh": "日本", "siteZh": "有田", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "cle-150532", "region": "japan", "titleZh": "青花缠枝花卉纹瓶", "periodZh": "日本，江户，17 世纪初", "countryZh": "日本", "siteZh": "有田", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "cle-99208", "region": "japan", "titleZh": "青花菊纹透雕香炉", "periodZh": "日本，江户，18 世纪", "countryZh": "日本", "siteZh": "平户", "typeGroup": "其他", "motifs": ["chrysanthemum"]},
    # ----- Korea -----
    {"id": "cle-154403", "region": "korea", "titleZh": "青花花鸟纹瓶", "periodZh": "朝鲜王朝，19 世纪末—20 世纪初", "countryZh": "朝鲜半岛", "siteZh": "", "typeGroup": "瓶壶", "motifs": ["bird", "floral"]},
    {"id": "cle-152328", "region": "korea", "titleZh": "青花花鸟纹罐", "periodZh": "朝鲜王朝，18 世纪", "countryZh": "朝鲜半岛", "siteZh": "", "typeGroup": "罐", "motifs": ["bird", "floral"]},
    {"id": "cle-543693", "region": "korea", "titleZh": "青花花卉纹八角水滴", "periodZh": "朝鲜王朝，18 世纪末", "countryZh": "朝鲜半岛", "siteZh": "", "typeGroup": "其他", "motifs": ["floral"]},
    # ----- Vietnam -----
    {"id": "met-40001", "region": "vietnam", "titleZh": "青花云象纹盘", "periodZh": "越南，15—16 世纪", "countryZh": "越南", "siteZh": "", "typeGroup": "盘碟", "motifs": ["animal", "cloudwave"]},
    {"id": "cle-147007", "region": "vietnam", "titleZh": "青花缠枝花卉纹罐", "periodZh": "越南，14 世纪", "countryZh": "越南", "siteZh": "", "typeGroup": "罐", "motifs": ["floral"]},
    # ----- Europe -----
    {"id": "met-199761", "region": "europe", "titleZh": "青花缠枝花卉纹盘（美第奇工坊）", "periodZh": "意大利，约 1575—1587 年", "countryZh": "意大利", "siteZh": "佛罗伦萨 · 美第奇工坊", "typeGroup": "盘碟", "motifs": ["floral"]},
    {"id": "met-194433", "region": "europe", "titleZh": "青花花卉纹执壶（美第奇工坊）", "periodZh": "意大利，约 1575—1580 年", "countryZh": "意大利", "siteZh": "佛罗伦萨 · 美第奇工坊", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "met-198704", "region": "europe", "titleZh": "青花《扫罗之死》故事纹盘", "periodZh": "意大利，约 1575—1580 年", "countryZh": "意大利", "siteZh": "佛罗伦萨 · 美第奇工坊", "typeGroup": "盘碟", "motifs": ["figure", "landscape", "floral"]},
    {"id": "met-207886", "region": "europe", "titleZh": "青花花卉纹盘（模板印花）", "periodZh": "意大利，约 1745 年", "countryZh": "意大利", "siteZh": "多恰（Doccia）", "typeGroup": "盘碟", "motifs": ["floral"]},
    {"id": "cle-675579", "region": "europe", "titleZh": "青花塔形花器", "periodZh": "荷兰，约 1690 年", "countryZh": "荷兰", "siteZh": "代尔夫特", "typeGroup": "其他", "motifs": ["figure", "floral", "geometric"]},
    {"id": "cle-125737", "region": "europe", "titleZh": "青花花卉纹瓶", "periodZh": "法国，约 1695—1700 年", "countryZh": "法国", "siteZh": "圣克卢", "typeGroup": "瓶壶", "motifs": ["floral"]},
    {"id": "cle-146749", "region": "europe", "titleZh": "青花花卉纹杯碟", "periodZh": "法国，1700—1720 年", "countryZh": "法国", "siteZh": "圣克卢", "typeGroup": "碗杯", "motifs": ["floral"]},
    {"id": "cle-141276", "region": "europe", "titleZh": "青花花卉纹杯碟", "periodZh": "法国，约 1775—1795 年", "countryZh": "法国", "siteZh": "尚蒂伊", "typeGroup": "碗杯", "motifs": ["floral"]},
    {"id": "cle-138441", "region": "europe", "titleZh": "青花折枝花纹盘", "periodZh": "法国，约 1775—1790 年", "countryZh": "法国", "siteZh": "", "typeGroup": "盘碟", "motifs": ["floral"]},
    # ----- Islamic world / The Met -----
    {"id": "met-451841", "region": "islamic", "titleZh": "青花葡萄纹盘", "periodZh": "奥斯曼土耳其，16 世纪第二季度", "countryZh": "土耳其", "siteZh": "", "typeGroup": "盘碟", "motifs": ["fruit", "floral"]},
    {"id": "met-451804", "region": "islamic", "titleZh": "青花双龙纹盘", "periodZh": "伊朗，约 1640 年", "countryZh": "伊朗", "siteZh": "", "typeGroup": "盘碟", "motifs": ["dragon", "floral"]},
    {"id": "met-451907", "region": "islamic", "titleZh": "仿青花蓝白碗", "periodZh": "伊朗，17 世纪", "countryZh": "伊朗", "siteZh": "", "typeGroup": "碗杯", "motifs": ["floral"]},
    {"id": "met-452959", "region": "islamic", "titleZh": "青花花卉纹盘", "periodZh": "伊朗，16 世纪末—17 世纪初", "countryZh": "伊朗", "siteZh": "", "typeGroup": "盘碟", "motifs": ["floral"]},
]

MET = json.loads((RAW / "met_final_raw.json").read_text(encoding="utf-8"))
CLE = json.loads((RAW / "cleveland_final_raw.json").read_text(encoding="utf-8"))


def first_int(year):
    return int(year) if year is not None else None


def century(year):
    return year // 100 + 1 if year is not None and year >= 0 else None


def century_label(begin, end):
    cb, ce = century(begin), century(end)
    if cb is None:
        return ""
    if ce is None or ce == cb:
        return f"{cb}世纪"
    return f"{cb}—{ce}世纪"


def background_color(im: Image.Image) -> str:
    """Median colour of the outer margin, used to make gallery cards seamless."""
    small = im.resize((200, 200), Image.LANCZOS).convert("RGB")
    arr = np.asarray(small)
    strips = [arr[:3].reshape(-1, 3), arr[-3:].reshape(-1, 3), arr[:, :3].reshape(-1, 3), arr[:, -3:].reshape(-1, 3)]
    edge = np.concatenate(strips, axis=0)
    rgb = np.median(edge, axis=0).astype(int)
    return "#{:02x}{:02x}{:02x}".format(*rgb)


def process_image(object_id: str) -> dict:
    src = SOURCE_IMAGES / f"{object_id}.jpg"
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    large = im.copy()
    large.thumbnail((1600, 1600), Image.LANCZOS)
    large.save(OBJECT_IMAGES / f"{object_id}.webp", "WEBP", quality=84, method=5)
    thumb = im.copy()
    thumb.thumbnail((480, 480), Image.LANCZOS)
    thumb.save(OBJECT_THUMBS / f"{object_id}.webp", "WEBP", quality=80, method=5)
    return {
        "image": f"assets/objects/{object_id}.webp",
        "imageSmall": f"assets/objects/thumbs/{object_id}.webp",
        "bgColor": background_color(im),
        "sourceImageSize": list(im.size),
    }


def met_record(meta: dict) -> dict:
    source_id = str(meta["id"]).split("-", 1)[1]
    o = MET[source_id]
    image_url = o.get("primaryImage") or o.get("primaryImageSmall")
    begin, end = first_int(o.get("objectBeginDate")), first_int(o.get("objectEndDate"))
    return {
        "id": meta["id"],
        "source": "met",
        "sourceName": "The Metropolitan Museum of Art",
        "sourceShort": "The Met",
        "sourceId": int(source_id),
        "sourceUrl": o.get("objectURL"),
        "accession": o.get("accessionNumber") or "",
        "title": o.get("title") or "Untitled",
        "titleZh": meta["titleZh"],
        "dateDisplay": o.get("objectDate") or "",
        "dateBegin": begin,
        "dateEnd": end,
        "centuryLabel": century_label(begin, end),
        "cultureRaw": o.get("culture") or o.get("country") or "",
        "periodRaw": o.get("period") or "",
        "medium": o.get("medium") or "",
        "dimensions": o.get("dimensions") or "",
        "maker": (o.get("artistDisplayName") or "").strip(),
        "creditLine": (o.get("creditLine") or "").strip(),
        "classification": o.get("classification") or "",
        "objectName": o.get("objectName") or "",
        "isPublicDomain": bool(o.get("isPublicDomain")),
        "license": "CC0 / Open Access" if o.get("isPublicDomain") else "check object rights",
        "imageSourceUrl": image_url,
        "imageCredit": "The Metropolitan Museum of Art, Open Access (CC0)",
        "regionKey": meta["region"],
        "regionZh": REGIONS[meta["region"]]["zh"],
        "countryZh": meta["countryZh"],
        "siteZh": meta.get("siteZh", ""),
        "periodZh": meta["periodZh"],
        "typeGroup": meta["typeGroup"],
        "motifKeys": meta["motifs"],
    }


def cle_record(meta: dict) -> dict:
    source_id = str(meta["id"]).split("-", 1)[1]
    o = CLE[source_id]
    image_url = (o.get("images") or {}).get("print", {}).get("url") or (o.get("images") or {}).get("web", {}).get("url")
    begin, end = first_int(o.get("creation_date_earliest")), first_int(o.get("creation_date_latest"))
    culture = o.get("culture") or []
    makers = "; ".join(c.get("name") or "" for c in (o.get("creators") or []) if c.get("name"))
    return {
        "id": meta["id"],
        "source": "cle",
        "sourceName": "Cleveland Museum of Art",
        "sourceShort": "Cleveland Museum of Art",
        "sourceId": int(source_id),
        "sourceUrl": o.get("url"),
        "accession": o.get("accession_number") or "",
        "title": o.get("title") or "Untitled",
        "titleZh": meta["titleZh"],
        "dateDisplay": o.get("creation_date") or "",
        "dateBegin": begin,
        "dateEnd": end,
        "centuryLabel": century_label(begin, end),
        "cultureRaw": "; ".join(culture),
        "periodRaw": "",
        "medium": o.get("technique") or "",
        "dimensions": o.get("measurements") or "",
        "maker": makers,
        "creditLine": o.get("creditline") or "",
        "classification": o.get("department") or "",
        "objectName": o.get("type") or "",
        "isPublicDomain": o.get("share_license_status") == "CC0",
        "license": o.get("share_license_status") or "",
        "imageSourceUrl": image_url,
        "imageCredit": "The Cleveland Museum of Art, Open Access (CC0)",
        "regionKey": meta["region"],
        "regionZh": REGIONS[meta["region"]]["zh"],
        "countryZh": meta["countryZh"],
        "siteZh": meta.get("siteZh", ""),
        "periodZh": meta["periodZh"],
        "typeGroup": meta["typeGroup"],
        "motifKeys": meta["motifs"],
    }


def main():
    # Remove stale generated images before rebuilding.
    for folder in (OBJECT_IMAGES, OBJECT_THUMBS):
        for p in folder.glob("*.webp"):
            if folder == OBJECT_IMAGES and p.parent.name == "thumbs":
                continue
            p.unlink()

    objects = []
    for meta in SELECTED:
        obj = met_record(meta) if meta["id"].startswith("met-") else cle_record(meta)
        if not obj.get("isPublicDomain"):
            raise SystemExit(f"not open access: {obj['id']}")
        if not obj.get("imageSourceUrl"):
            raise SystemExit(f"no image URL: {obj['id']}")
        obj.update(process_image(obj["id"]))
        obj["sortOrder"] = len(objects)
        objects.append(obj)

    # Curated ordering: chronological, with the hero object first.
    objects.sort(key=lambda o: (o["id"] != "met-39638", o["dateBegin"] if o["dateBegin"] is not None else 9999, o["title"]))
    for i, obj in enumerate(objects):
        obj["sortOrder"] = i

    # Keep IDs unique.
    assert len({o["id"] for o in objects}) == len(objects)

    (OUT / "objects.json").write_text(json.dumps(objects, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "motifs.json").write_text(json.dumps(MOTIFS, ensure_ascii=False, indent=2), encoding="utf-8")

    source_counts = {}
    region_counts = {}
    for o in objects:
        source_counts[o["sourceName"]] = source_counts.get(o["sourceName"], 0) + 1
        region_counts[o["regionKey"]] = region_counts.get(o["regionKey"], 0) + 1

    starts = [o["dateBegin"] for o in objects if o["dateBegin"] is not None]
    ends = [o["dateEnd"] for o in objects if o["dateEnd"] is not None]
    meta = {
        "siteVersion": "0.1",
        "generatedAt": "2026-12-18",
        "objectCount": len(objects),
        "sourceCounts": source_counts,
        "regionCounts": region_counts,
        "dateRange": {"start": min(starts), "end": max(ends), "label": "14—20 世纪"},
        "motifCount": len(MOTIFS),
        "sources": [
            {
                "name": "The Metropolitan Museum of Art",
                "api": "https://collectionapi.metmuseum.org/public/collection/v1/objects/{id}",
                "searchApi": "https://collectionapi.metmuseum.org/public/collection/v1.1/search",
                "note": "Object records retrieved 2026-12-18. v1.1 search uses offset/limit pagination; the older v1 search endpoint was retired on 2026-10-01."
            },
            {
                "name": "Cleveland Museum of Art",
                "api": "https://openaccess-api.clevelandart.org/api/artworks/",
                "note": "Open Access search + object endpoint; retrieved 2026-12-18. Only CC0 records with images were used."
            }
        ],
        "notes": [
            "这是一个主题性样本，不是各馆全部蓝白器收藏，也不是随机抽样。",
            "器物名称保留馆方英文原题；中文题名为项目译写，用于中文界面的阅读辅助。",
            "纹样标签由项目组根据标题与图像进行的视觉工作标签，不是馆方字段；可以多标。",
            "航线图是解释性的示意综合，不表示任何单件器物的实际流传路径，也不等同于精确的贸易统计。",
            "窑火实验室仅演示钴料、温度、气氛等变量之间的示意关系，不是科学预测、材料检测或器物复仿制。",
            "本轮切片使用 The Met 与 Cleveland Museum of Art 两家机构；Art Institute of Chicago 等来源留待后续扩展。"
        ],
        "search": {
            "retrievedAt": "2026-12-18",
            "met": {
                "searchEndpoint": "https://collectionapi.metmuseum.org/public/collection/v1.1/search",
                "queries": [
                    "departmentId=6 · hasImages=true · q=blue and white / blue and white dish / blue and white porcelain / Jingdezhen",
                    "departmentId=14 · hasImages=true · q=blue and white / blue and white porcelain",
                    "departmentId=12 · hasImages=true · q=blue and white / blue and white porcelain"
                ],
                "endpointNote": "The original v1 /search endpoint was retired on 2026-10-01 and returned a 410 notice; object records were read from /public/collection/v1/objects/{id}."
            },
            "cleveland": {
                "searchEndpoint": "https://openaccess-api.clevelandart.org/api/artworks/",
                "queries": [
                    "q=blue and white porcelain · has_image=1 · cc0=1",
                    "targeted review: Iznik · Arita · Delft blue · Hirado · blue and white Japan"
                ]
            }
        },
        "selection": [
            "要求对象有图像，且馆方权利标记为公共领域或 CC0。",
            "以标题、馆方分类和可见图像共同判断是否为蓝白装饰（underglaze cobalt-blue 或 tin-glazed blue），排除明显非陶瓷、绘画、织物与黑白摄影记录。",
            "为控制‘青花’主题的边界，本轮优先保留以釉下钴蓝为主要装饰色的器物；带明显多彩釉上装饰的器物大多不进入首轮样本。",
            "选样不是随机抽样；优先纳入图像清楚、元数据可核、能覆盖不同地区和世纪的器物。",
            "中文题名、纹样标签和地区归并为项目组工作字段，馆方原始标题、文化字段、材质与链接均保留。"
        ],
        "reading": [
            "Finlay, Robert. The Pilgrim Art: Cultures of Porcelain in World History. University of California Press, 2010.",
            "Carswell, John. Blue and White: Chinese Porcelain Around the World. British Museum Press, 2000.",
            "The Metropolitan Museum of Art, Heilbrunn Timeline of Art History (essays and object records on Chinese, Japanese, Islamic and European ceramics).",
            "Cleveland Museum of Art, Open Access collection records and object labels."
        ],
        "credits": [
            "ECharts 5.6.0 (Apache License 2.0), bundled locally.",
            "ECharts world map data (Natural Earth-derived, public domain), bundled locally.",
            "Hero object: Plate with fish, The Metropolitan Museum of Art, object 39638, Open Access (CC0)."
        ],
        "caveats": [
            "themes are not exhaustive",
            "visual tags are interpretive",
            "routes are not object-level provenance",
            "kiln lab is illustrative"
        ]
    }
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print("objects", len(objects))
    print("sources", source_counts)
    print("regions", region_counts)
    print("dates", min(starts), max(ends))
    print("motifs", len(MOTIFS))


if __name__ == "__main__":
    main()
