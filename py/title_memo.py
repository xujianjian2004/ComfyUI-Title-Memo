"""
ComfyUI-Title-Memo - 画布注释节点
作者: 穿山阅海（WOSAI STUDIO）| 版本: 4.0
COPYRIGHT © WOSAI STUDIO | 穿山阅海
"""

# 分类前缀
CATEGORY_PREFIX = "⚡️穿山阅海 / "


class TitleMemo:
    """
    画布注释节点 - 无输入输出端口，所有渲染与交互由前端 JS 处理。
    支持 Markdown、渐变、预设样式、自定义样式等功能。
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {}}

    RETURN_TYPES = ()
    OUTPUT_NODE = False
    FUNCTION = "execute"
    CATEGORY = CATEGORY_PREFIX + "工具"

    DESCRIPTION = "可自由编辑的画布注释节点，支持Markdown/渐变/预设样式"

    def execute(self):
        return ()


NODE_CLASS_MAPPINGS = {
    "Title_Memo": TitleMemo,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "Title_Memo": "Title-Memo",
}


# ── V3 API 版本（comfy_api 可用时由根 __init__.py 覆盖注册）──────────────
try:
    from comfy_api.latest import io as _io

    class TitleMemo_V3(_io.ComfyNode):

        @classmethod
        def define_schema(cls):
            return _io.Schema(
                node_id="Title_Memo",
                display_name="画布注释 Title-Memo",
                category=CATEGORY_PREFIX + "工具",
                description="可自由编辑的画布注释节点，支持Markdown/渐变/预设样式",
                inputs=[],
                outputs=[],
            )

        @classmethod
        def execute(cls):
            return _io.NodeOutput()
except ImportError:
    pass  # V1-only 环境（旧版 ComfyUI）
