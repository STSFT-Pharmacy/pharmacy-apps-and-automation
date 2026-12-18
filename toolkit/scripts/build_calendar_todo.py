#!/usr/bin/env python3
"""Builds power_app/CalendarTodo_solution.zip: a two-screen canvas app (Calendar <-> To-do list).
Template = templates/guide_app_src (packs and imports). Needs `pac` on PATH. Dummy/no data sources: the
to-do list lives in a collection, so it resets when the app closes (shortcut: swap for a SharePoint list)."""
import os, re, shutil, subprocess, tempfile, zipfile, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATE = os.path.join(ROOT, "templates", "guide_app_src")
GUIDE_ZIP = os.path.join(ROOT, "templates", "guide_solution.zip")
OUT_ZIP = os.path.join(ROOT, "out", "CalendarTodo_solution.zip")
APP, SOLUTION, TITLE = "cr5d5_calendartodo_6b3d1", "CalendarTodoSolution", "Calendar and To-do"
BLUE, DARK = "RGBA(43, 87, 154, 1)", "RGBA(33, 43, 50, 1)"


def label(name, text, x, y, w, h, z, size=16, bold=False, color="", align="Left"):
    return f"""
    {name} As Label:
        AutoHeight: =false
        Color: ={color}
        DisplayMode: =DisplayMode.Edit
        FontSize: ={size}
        FontWeight: =FontWeight.{'Bold' if bold else 'Normal'}
        Height: ={h}
        OnChange: =false
        PCFTeamsTheme: ="default"
        Text: ={text}
        Alignment: =Align.{align}
        Width: ={w}
        X: ={x}
        Y: ={y}
        ZIndex: ={z}
"""


def button(name, text, onselect, x, y, w, h, z, fill=BLUE, color="RGBA(255, 255, 255, 1)", visible=None):
    vis = f"        Visible: ={visible}\n" if visible else ""
    return f"""
    {name} As Button:
        BorderColor: ={fill}
        DisabledBorderColor: =
        DisabledFillColor: =
        DisabledTextColor: =
        DisplayMode: =DisplayMode.Edit
        FillColor: ={fill}
        Height: ={h}
        HoverBorderColor: =
        HoverFillColor: =
        HoverTextColor: =
        OnChange: =false
        OnSelect: ={onselect}
        PCFTeamsTheme: ="default"
        PressedBorderColor: =
        PressedFillColor: =
        PressedTextColor: =
        Text: ={text}
        TextColor: ={color}
{vis}        Width: ={w}
        X: ={x}
        Y: ={y}
        ZIndex: ={z}
"""


def calendar():
    s = """Screen_Calendar As screen:
    LoadingSpinnerColor: =RGBA(98, 100, 167, 1)
    OnVisible: |-
        =If(
            IsBlank(varMonth),
            Set(varMonth, Date(Year(Today()), Month(Today()), 1));
            Set(varSel, Today());
            ClearCollect(colTodos, {Title: "", Due: Today(), Done: false});
            Clear(colTodos)
        )
"""
    z = 1
    s += label("lblMonth", 'Text(varMonth, "mmmm yyyy")', 140, 20, 600, 50, z, 28, True); z += 1
    s += button("btnPrev", '"<"', "Set(varMonth, DateAdd(varMonth, -1, TimeUnit.Months))", 60, 20, 70, 50, z); z += 1
    s += button("btnNext", '">"', "Set(varMonth, DateAdd(varMonth, 1, TimeUnit.Months))", 750, 20, 70, 50, z); z += 1
    s += button("btnToday", '"Today"', "Set(varMonth, Date(Year(Today()), Month(Today()), 1)); Set(varSel, Today())", 830, 20, 70, 50, z); z += 1
    s += button("btnToTodo", '"To-do list >"', "Navigate(Screen_Todo, ScreenTransition.None)", 1000, 20, 300, 50, z); z += 1
    for i, d in enumerate(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]):
        s += label(f"lblDow{i}", f'"{d}"', 60 + i * 120, 90, 120, 30, z, 15, True, BLUE, "Center"); z += 1
    for i in range(42):
        d = f"DateAdd(varMonth, {i} - (Weekday(varMonth, StartOfWeek.Monday) - 1), TimeUnit.Days)"
        s += button(f"btnDay{i}", f"Text(Day({d}))", f"Set(varSel, {d})",
                    60 + (i % 7) * 120, 125 + (i // 7) * 70, 116, 66, z,
                    fill=f"If({d} = Today(), {BLUE}, If({d} = varSel, RGBA(189, 215, 238, 1), RGBA(255, 255, 255, 1)))",
                    color=f"If({d} = Today(), RGBA(255, 255, 255, 1), If(Month({d}) <> Month(varMonth), RGBA(160, 160, 160, 1), {DARK}))"); z += 1
    s += label("lblSel", 'Text(varSel, "dddd d mmmm yyyy")', 60, 560, 840, 36, z, 20, True, DARK); z += 1
    s += label("lblSelCount", 'CountRows(Filter(colTodos, Due = varSel)) & " to-do item(s) on this day"', 60, 598, 840, 30, z, 15); z += 1
    return s


def todo():
    s = """
Screen_Todo As screen:
    LoadingSpinnerColor: =RGBA(98, 100, 167, 1)
"""
    z = 1
    s += label("lblTodoTitle", '"To-do list"', 60, 20, 600, 50, z, 28, True); z += 1
    s += button("btnToCal", '"< Calendar"', "Navigate(Screen_Calendar, ScreenTransition.None)", 1000, 20, 300, 50, z); z += 1
    s += label("lblAddFor", '"New item for " & Text(varSel, "ddd d mmm yyyy")', 60, 90, 700, 30, z, 15, True, BLUE); z += 1
    s += """
    txtNew As 'Text box':
        AccessibleLabel: =
        DisplayMode: =DisplayMode.Edit
        Height: =50
        PCFTeamsTheme: ="default"
        Placeholder: ="What needs doing?"
        Width: =820
        X: =60
        Y: =125
        ZIndex: =%d
""" % z
    z += 1
    add = 'If(!IsBlank(txtNew.Value), Collect(colTodos, {Title: txtNew.Value, Due: varSel, Done: false}); Reset(txtNew))'
    s += button("btnAdd", '"Add"', add, 900, 125, 160, 50, z); z += 1
    for i in range(1, 11):
        n, vis = f"Index(colTodos, {i})", f"CountRows(colTodos) >= {i}"
        y = 190 + (i - 1) * 54
        s += label(f"lblItem{i}", f'If({vis}, If({n}.Done, "[x]  ", "[ ]  ") & Text({n}.Due, "ddd d mmm") & "   " & {n}.Title, "")', 60, y, 820, 46, z, 17); z += 1
        s += button(f"btnDone{i}", f'If({n}.Done, "Undo", "Done")', f"Patch(colTodos, {n}, {{Done: !{n}.Done}})", 900, y, 120, 46, z, visible=vis); z += 1
        s += button(f"btnDel{i}", '"Delete"', f"Remove(colTodos, {n})", 1030, y, 120, 46, z, fill="RGBA(168, 0, 0, 1)", visible=vis); z += 1
    return s


def build():
    os.makedirs(os.path.dirname(OUT_ZIP), exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        src = os.path.join(work, "src")
        shutil.copytree(TEMPLATE, src)
        os.remove(os.path.join(src, "Src", "Screen_Guide.fx.yaml"))
        open(os.path.join(src, "Src", "Screen_Calendar.fx.yaml"), "w", encoding="utf-8").write(calendar() + "\n" + todo())
        # two screens must be two files
        full = open(os.path.join(src, "Src", "Screen_Calendar.fx.yaml"), encoding="utf-8").read()
        a, b = full.split("\nScreen_Todo As screen:", 1)
        open(os.path.join(src, "Src", "Screen_Calendar.fx.yaml"), "w", encoding="utf-8").write(a + "\n")
        open(os.path.join(src, "Src", "Screen_Todo.fx.yaml"), "w", encoding="utf-8").write("Screen_Todo As screen:" + b)

        p = os.path.join(src, "CanvasManifest.json")
        m = open(p, encoding="utf-8").read().replace("Ward List Converter Guide", TITLE)
        m = re.sub(r'"ScreenOrder": \[[^\]]*\]', '"ScreenOrder": [\n    "Screen_Calendar",\n    "Screen_Todo"\n  ]', m)
        open(p, "w", encoding="utf-8").write(m)
        p = os.path.join(src, "Other", "Src", "_EditorState.pa.yaml")
        e = open(p, encoding="utf-8").read().replace("    - Screen_Guide", "    - Screen_Calendar\n    - Screen_Todo")
        open(p, "w", encoding="utf-8").write(e)

        msapp = os.path.join(work, "app.msapp")
        r = subprocess.run(["pac", "canvas", "pack", "--sources", src, "--msapp", msapp, "--overwrite"], capture_output=True, text=True)
        print(r.stdout[-1500:], r.stderr[-500:])
        r.check_returncode()

        g = zipfile.ZipFile(GUIDE_ZIP)
        rd = lambda n: g.read(n).decode("utf-8-sig")
        old = "cr5d5_wardlistguide_3c7b1"
        sol = rd("solution.xml").replace(old, APP).replace("WardListConverterGuideSolution", SOLUTION)
        cust = rd("customizations.xml").replace(old, APP).replace("Ward List Converter Guide", TITLE)
        ct = rd("[Content_Types].xml").replace(old, APP)
        for name, t in (("solution.xml", sol), ("customizations.xml", cust), ("[Content_Types].xml", ct)):
            assert "ardlist" not in t.lower() and "uide" not in t, name
        with zipfile.ZipFile(OUT_ZIP, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("[Content_Types].xml", "﻿" + ct)
            z.writestr("solution.xml", sol)
            z.writestr("customizations.xml", cust)
            z.write(msapp, f"CanvasApps/{APP}_DocumentUri.msapp")
            z.writestr(f"CanvasApps/{APP}_BackgroundImageUri", g.read(f"CanvasApps/{old}_BackgroundImageUri"))
    print("wrote", OUT_ZIP, os.path.getsize(OUT_ZIP))


if __name__ == "__main__":
    build()
