"""Chinese task-card regression for the shared one-sentence meal and dispatch parser."""

from test_mobile import C, F, host
from pathlib import Path
from unittest.mock import patch
import tempfile, unittest


class ChineseBrief(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        temporary = patch.object(C, "DB", Path(folder.name) / "brief.sqlite3")
        temporary.start()
        self.addCleanup(temporary.stop)
        C.setup()

    def test_clock_quantity_and_cost(self):
        for text, name, dest, clock, points in [
            (
                "麻烦你从桂园食堂带一份虾仁蒸蛋，十二点二十前送到梅园宿舍区，最多五积分",
                "虾仁蒸蛋",
                "residence",
                740,
                5,
            ),
            (
                "帮我从桂园食堂带一份牛肉面不加香菜，12:20前送到图书馆，最多5积分",
                "牛肉面不加香菜",
                "library",
                740,
                5,
            ),
            (
                "帮我从桂园食堂捎杯少糖豆浆，十二点半之前送到梅园宿舍，预算五积分",
                "少糖豆浆",
                "residence",
                750,
                5,
            ),
            (
                "从湖滨食堂拿两份热干面，到梅园宿舍区，12点15分前，最多4积分",
                "两份热干面",
                "residence",
                735,
                4,
            ),
            (
                "请从桂园食堂带一份番茄炒蛋，到梅园宿舍，十二点前送达，四积分",
                "番茄炒蛋",
                "residence",
                720,
                4,
            ),
            (
                "从桂园食堂带一杯柠檬茶，12点一刻前送到梅园宿舍区，不超过五个积分",
                "柠檬茶",
                "residence",
                735,
                5,
            ),
            (
                "请帮我带份蛋炒饭 中午十二点半前到 梅园宿舍 五积分",
                "蛋炒饭",
                "residence",
                750,
                5,
            ),
            (
                "请帮我从桂园食堂带一碗牛肉面到梅园宿舍，12:30前，最多5积分",
                "牛肉面",
                "residence",
                750,
                5,
            ),
            (
                "请从桂园食堂带份鸡蛋羹去梅园宿舍区，最晚12点半，5积分",
                "鸡蛋羹",
                "residence",
                750,
                5,
            ),
            (
                "今天中午从梅园食堂带一杯无糖豆浆到图书馆总馆，12点20，预算6积分",
                "无糖豆浆",
                "library",
                740,
                6,
            ),
            ("帮我带一杯拿铁，十二点之前，五积分", "拿铁", "residence", 720, 5),
            ("最晚十二点十分帮我带盒饭，酬谢3积分", "盒饭", "residence", 730, 3),
            ("帮我带饭，二十分钟以内到，4积分", "饭", "residence", 715, 4),
            (
                "帮我带一份玉米饼，半小时内送达，最多3积分",
                "玉米饼",
                "residence",
                725,
                3,
            ),
            (
                "麻烦去桂园食堂买一份热干面，12点20前送至图书馆，给5积分",
                "热干面",
                "library",
                740,
                5,
            ),
            (
                "从湖滨食堂带两杯拿铁，12点整之前送到图书馆，5积分",
                "两杯拿铁",
                "library",
                720,
                5,
            ),
            ("我想点一杯豆浆，半小时内到图书馆，2积分", "豆浆", "library", 725, 2),
            ("牛肉面 最迟12点30分送达，预算4积分", "牛肉面", "residence", 750, 4),
            (
                "来一碗牛肉面，下午1:10之前送达，跑腿费最多 5 个积分",
                "牛肉面",
                "residence",
                790,
                5,
            ),
            ("牛肉面 最晚在十二点半前到，预算4积分", "牛肉面", "residence", 750, 4),
        ]:
            for route in ("preview", "dispatch/parse"):
                with self.subTest(text=text, route=route):
                    v = host(route, {"brief": text})
                    self.assertEqual(
                        (v["item"], v["dest"], v["deadline"], v["points"]),
                        (name, dest, clock, points),
                    )
        self.assertIsNone(host()["order"])

    def test_invalid_terms_require_clarification(self):
        for term in (
            "明天12点前",
            "12:99前",
            "12：00前，最多12积分",
            "明中午十二点",
            "十二积分",
            "负时间-10分钟内",
            "1.5积分",
            "12.10前",
            "12:345",
            "晚上12点",
            "十二点和12:40之前",
            "12:40前，二十分钟以内",
            "3积分和4积分",
            "零积分",
            "4分",
            "负五积分",
            "三到四积分",
            "12点后送到",
            "12点15分后",
            "12点5份鸡蛋饼",
        ):
            for route in ("preview", "dispatch/parse"):
                with (
                    self.subTest(term=term, route=route),
                    self.assertRaises((ValueError, C.llm.Issue)),
                ):
                    host(route, {"brief": "帮我带一份热干面，" + term})
        self.assertIsNone(host()["order"])
