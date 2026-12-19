// 来自 #27 报价基准表（本地离线副本）
export default {
  "event": "江城造物节",
  "notice": "示例演示数据，不含任何真实客户历史报价，不外传历史报价单",
  "prices": [
    {
      "code": "M01",
      "name": "高清喷绘布",
      "mode": "area",
      "unitCents": 3850
    },
    {
      "code": "M02",
      "name": "写真覆板",
      "mode": "area",
      "unitCents": 6500
    },
    {
      "code": "M03",
      "name": "双面立牌",
      "mode": "count",
      "unitCents": 15800
    },
    {
      "code": "M04",
      "name": "铝合金桁架",
      "mode": "area",
      "unitCents": 9600
    },
    {
      "code": "M05",
      "name": "防滑地贴",
      "mode": "area",
      "unitCents": 5200
    },
    {
      "code": "M06",
      "name": "展陈桌",
      "mode": "count",
      "unitCents": 8500
    },
    {
      "code": "M07",
      "name": "亚克力桌牌",
      "mode": "count",
      "unitCents": 2250
    },
    {
      "code": "M08",
      "name": "灯箱软膜",
      "mode": "area",
      "unitCents": 12800
    },
    {
      "code": "M09",
      "name": "定制道旗",
      "mode": "count",
      "unitCents": 13600
    },
    {
      "code": "M10",
      "name": "活动地毯",
      "mode": "area",
      "unitCents": 1850
    }
  ],
  "points": [
    {
      "id": "P01",
      "name": "主舞台背景板",
      "material": "M01",
      "mode": "area",
      "length": 12,
      "width": 4.5,
      "qty": 1
    },
    {
      "id": "P02",
      "name": "入口签到墙",
      "material": "M02",
      "mode": "area",
      "length": 5,
      "width": 2.8,
      "qty": 1
    },
    {
      "id": "P03",
      "name": "导视立牌",
      "material": "M03",
      "mode": "count",
      "length": null,
      "width": null,
      "qty": 8
    },
    {
      "id": "P04",
      "name": "展位桁架",
      "material": "M04",
      "mode": "area",
      "length": 3,
      "width": 2.5,
      "qty": 6
    },
    {
      "id": "P05",
      "name": "动线地贴",
      "material": "M05",
      "mode": "area",
      "length": 0.8,
      "width": 0.45,
      "qty": 16
    },
    {
      "id": "P06",
      "name": "市集展桌",
      "material": "M06",
      "mode": "count",
      "length": null,
      "width": null,
      "qty": 24
    },
    {
      "id": "P07",
      "name": "展商桌牌",
      "material": "M07",
      "mode": "count",
      "length": null,
      "width": null,
      "qty": 24
    },
    {
      "id": "P08",
      "name": "主题灯箱",
      "material": "M08",
      "mode": "area",
      "length": 2.4,
      "width": 1.8,
      "qty": 2
    },
    {
      "id": "P09",
      "name": "沿街道旗",
      "material": "M09",
      "mode": "count",
      "length": null,
      "width": null,
      "qty": 18
    },
    {
      "id": "P10",
      "name": "舞台地毯",
      "material": "M10",
      "mode": "area",
      "length": 12,
      "width": 6,
      "qty": 1
    },
    {
      "id": "P11",
      "name": "合影打卡墙",
      "material": "M02",
      "mode": "area",
      "length": 4.5,
      "width": 3,
      "qty": 1
    },
    {
      "id": "P12",
      "name": "出口指示牌",
      "material": "M03",
      "mode": "count",
      "length": null,
      "width": null,
      "qty": 2
    }
  ],
  "quote": {
    "taxRate": 6,
    "rows": [
      {
        "id": "P01",
        "name": "主舞台背景板",
        "material": "M01",
        "mode": "area",
        "length": 12,
        "width": 4.5,
        "qty": 1,
        "unitCents": 3850,
        "subtotalCents": 207900
      },
      {
        "id": "P02",
        "name": "入口签到墙",
        "material": "M02",
        "mode": "area",
        "length": 5,
        "width": 2.8,
        "qty": 1,
        "unitCents": 6500,
        "subtotalCents": 91000
      },
      {
        "id": "P03",
        "name": "导视立牌",
        "material": "M03",
        "mode": "count",
        "length": null,
        "width": null,
        "qty": 8,
        "unitCents": 15800,
        "subtotalCents": 126400
      },
      {
        "id": "P04",
        "name": "展位桁架",
        "material": "M04",
        "mode": "area",
        "length": 3,
        "width": 2.5,
        "qty": 6,
        "unitCents": 9600,
        "subtotalCents": 432000
      },
      {
        "id": "P05",
        "name": "动线地贴",
        "material": "M05",
        "mode": "area",
        "length": 0.8,
        "width": 0.45,
        "qty": 16,
        "unitCents": 5200,
        "subtotalCents": 29952
      },
      {
        "id": "P06",
        "name": "市集展桌",
        "material": "M06",
        "mode": "count",
        "length": null,
        "width": null,
        "qty": 24,
        "unitCents": 8500,
        "subtotalCents": 204000
      },
      {
        "id": "P07",
        "name": "展商桌牌",
        "material": "M07",
        "mode": "count",
        "length": null,
        "width": null,
        "qty": 24,
        "unitCents": 2250,
        "subtotalCents": 54000
      },
      {
        "id": "P08",
        "name": "主题灯箱",
        "material": "M08",
        "mode": "area",
        "length": 2.4,
        "width": 1.8,
        "qty": 2,
        "unitCents": 12800,
        "subtotalCents": 110592
      },
      {
        "id": "P09",
        "name": "沿街道旗",
        "material": "M09",
        "mode": "count",
        "length": null,
        "width": null,
        "qty": 18,
        "unitCents": 13600,
        "subtotalCents": 244800
      },
      {
        "id": "P10",
        "name": "舞台地毯",
        "material": "M10",
        "mode": "area",
        "length": 12,
        "width": 6,
        "qty": 1,
        "unitCents": 1850,
        "subtotalCents": 133200
      },
      {
        "id": "P11",
        "name": "合影打卡墙",
        "material": "M02",
        "mode": "area",
        "length": 4.5,
        "width": 3,
        "qty": 1,
        "unitCents": 6500,
        "subtotalCents": 87750
      },
      {
        "id": "P12",
        "name": "出口指示牌",
        "material": "M03",
        "mode": "count",
        "length": null,
        "width": null,
        "qty": 2,
        "unitCents": 15800,
        "subtotalCents": 31600
      }
    ],
    "subtotalCents": 1753194,
    "taxCents": 105192,
    "totalCents": 1858386,
    "uppercase": "壹万捌仟伍佰捌拾叁元捌角陆分"
  }
};
