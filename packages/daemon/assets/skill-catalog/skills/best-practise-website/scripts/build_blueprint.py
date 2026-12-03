#!/usr/bin/env python3
"""Turn a blueprint.json into one self-contained HTML page.

The page shows the brief, what the research found, the sitemap as a tree, the
header/footer navigation, and the section-by-section architecture of each page
with a small wireframe per section.

    python3 build_blueprint.py blueprint.json                # writes blueprint.html beside it
    python3 build_blueprint.py blueprint.json -o out.html --open
    python3 build_blueprint.py blueprint.json --shots        # also save desktop + phone screenshots
    python3 build_blueprint.py --types                        # list wireframe types

Standard library only. The spec format is documented in
references/blueprint-spec.md; assets/example-blueprint.json is a full example.
The script also prints best-practice warnings (too many menu items, a page with
no action, proof sections with no real source, and so on). Fix them or be able
to say why they do not apply.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE.parent / "assets" / "blueprint-template.html"

SCOPE_LABEL = {
    "landing": "Landing page only (one page)",
    "full": "Full website (several pages)",
    "landing-then-full": "Landing page now, full website after",
}
PROOF_TYPES = {"logos", "stats", "testimonial"}
KNOWN = {
    "top": {"_comment", "project", "tagline", "date", "lang", "dir", "brief", "research", "navigation", "sitemap",
            "pages", "pages_summary", "decisions", "needs", "build", "next"},
    "brief": {"purpose", "scope", "audience", "primary_action", "secondary_action", "languages", "tone", "stack",
              "editing", "more"},
    "research": {"summary", "findings", "references"},
    "navigation": {"logo", "items", "cta", "note", "footer"},
    "sitemap": {"summary", "root", "utility", "languages"},
    "node": {"id", "page", "title", "path", "job", "cta", "count", "template", "phase", "tags", "children"},
    "page": {"id", "title", "path", "goal", "sections"},
    "section": {"name", "type", "job", "content", "cta", "proof", "motion", "mobile", "note"},
}


def unknown(obj, kind: str, where: str, out: list) -> None:
    if isinstance(obj, dict):
        for key in obj:
            if key not in KNOWN[kind]:
                out.append(f'{where}: "{key}" is not a known field and is not shown on the page '
                           f'(known: {", ".join(sorted(KNOWN[kind] - {"_comment"}))}).')


def e(value) -> str:
    return html.escape(str(value), quote=True)


def slug(value: str) -> str:
    out = re.sub(r"[^a-zA-Z0-9]+", "-", str(value)).strip("-").lower()
    return out or "x"


def as_list(value) -> list:
    if value is None or value == "":
        return []
    return value if isinstance(value, list) else [value]


# --------------------------------------------------------------------------
# Wireframes: one small schematic per section type, drawn in a 200 x 120 box.
# l = text line, h = heading bar, b = picture/media, a = action, t = tinted band
# --------------------------------------------------------------------------

def R(cls, x, y, w, h, r=2.5):
    return f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>'


def C(cls, cx, cy, r):
    return f'<circle class="{cls}" cx="{cx}" cy="{cy}" r="{r}"/>'


def lines(x, y, w, n, gap=9, last=0.6):
    return "".join(R("l", x, y + i * gap, w if i < n - 1 or n == 1 else round(w * last), 4) for i in range(n))


def wf_hero():
    return (R("h", 16, 30, 82, 10) + R("h", 16, 45, 60, 10) + lines(16, 64, 74, 2)
            + R("a", 16, 88, 36, 12, 6) + R("l", 58, 88, 30, 12, 6) + R("b", 112, 18, 72, 84, 5))


def wf_hero_center():
    return (R("h", 44, 22, 112, 10) + R("h", 62, 37, 76, 10) + R("l", 56, 55, 88, 4) + R("l", 70, 64, 60, 4)
            + R("a", 82, 76, 36, 12, 6) + R("b", 28, 98, 144, 22, 4))


def wf_hero_media():
    return (R("b", 0, 0, 200, 120, 0) + R("h", 16, 60, 96, 10) + R("h", 16, 75, 64, 10)
            + R("a", 16, 94, 36, 12, 6))


def wf_logos():
    return R("l", 70, 32, 60, 4) + "".join(R("b", 16 + i * 35, 52, 28, 18, 4) for i in range(5))


def wf_text():
    return R("h", 16, 28, 60, 9) + lines(16, 48, 72, 4) + lines(108, 30, 76, 6)


def wf_problem():
    return (R("h", 16, 20, 90, 9) + "".join(
        C("s", 22, 48 + i * 20, 5) + R("l", 34, 45 + i * 20, 110 - i * 14, 5) for i in range(3)))


def wf_features():
    cards = "".join(R("b", 16 + i * 58, 42, 52, 60, 5) + C("h", 28 + i * 58, 55, 5)
                    + R("h", 24 + i * 58, 68, 30, 5) + lines(24 + i * 58, 80, 36, 2, 8) for i in range(3))
    return R("h", 16, 18, 74, 9) + cards


def wf_split():
    return R("b", 16, 22, 78, 76, 5) + R("h", 108, 34, 70, 9) + lines(108, 52, 76, 3) + R("a", 108, 84, 32, 11, 5.5)


def wf_steps():
    out = R("h", 16, 18, 66, 9) + R("l", 40, 57, 120, 2, 1)
    for i in range(3):
        cx = 40 + i * 60
        out += C("h", cx, 58, 9) + R("h", cx - 18, 78, 36, 5) + R("l", cx - 22, 89, 44, 4) + R("l", cx - 16, 97, 32, 4)
    return out


def wf_showcase():
    return (R("h", 16, 14, 70, 9) + R("b", 16, 32, 104, 74, 5) + R("b", 126, 32, 58, 34, 5)
            + R("b", 126, 72, 58, 34, 5))


def wf_stats():
    return "".join(R("h", 18 + i * 44, 40, 30, 16, 3) + R("l", 18 + i * 44, 64, 34, 4)
                   + R("l", 18 + i * 44, 72, 22, 4) for i in range(4))


def wf_testimonial():
    return (R("h", 30, 26, 140, 8) + R("h", 30, 40, 120, 8) + R("h", 30, 54, 84, 8)
            + C("b", 40, 86, 10) + R("l", 56, 80, 44, 5) + R("l", 56, 90, 30, 4))


def wf_pricing():
    out = R("h", 66, 12, 68, 9)
    for i in range(3):
        x = 18 + i * 56
        tall = i == 1
        y, h = (28, 84) if tall else (36, 70)
        out += (R("b", x, y, 50, h, 5) + R("h", x + 8, y + 10, 24, 6) + lines(x + 8, y + 24, 34, 3, 8, 0.8)
                + R("a" if tall else "l", x + 8, y + h - 18, 34, 10, 5))
    return out


def wf_comparison():
    out = R("h", 16, 14, 80, 9)
    for i in range(4):
        y = 36 + i * 18
        out += R("l", 16, y, 60, 5) + R("b", 100, y - 3, 36, 11, 3) + R("a" if i == 0 else "h", 146, y - 3, 36, 11, 3)
    return out


def wf_faq():
    out = R("h", 16, 16, 60, 9)
    for i in range(4):
        y = 36 + i * 19
        out += R("b", 16, y, 168, 14, 4) + R("h", 24, y + 5, 70 + (i % 2) * 20, 4) + R("h", 170, y + 5, 7, 4)
    return out


def wf_cta():
    return (R("t", 0, 0, 200, 120, 0) + R("h", 42, 38, 116, 10) + R("l", 62, 56, 76, 4)
            + R("a", 78, 72, 44, 14, 7))


def wf_form():
    fields = "".join(R("b", 104, 22 + i * 19, 80, 13, 3) for i in range(3))
    return R("h", 16, 26, 68, 9) + lines(16, 44, 70, 3) + fields + R("b", 104, 79, 80, 13, 3) + R("a", 104, 98, 38, 12, 6)


def wf_team():
    return R("h", 16, 16, 60, 9) + "".join(
        C("b", 38 + i * 42, 58, 15) + R("h", 24 + i * 42, 82, 28, 5) + R("l", 26 + i * 42, 92, 24, 4)
        for i in range(4))


def wf_articles():
    return R("h", 16, 14, 60, 9) + "".join(
        R("b", 16 + i * 58, 34, 52, 36, 5) + R("h", 16 + i * 58, 78, 44, 5) + lines(16 + i * 58, 90, 48, 2, 8)
        for i in range(3))


def wf_scene():
    return (R("b", 16, 14, 150, 92, 5) + R("h", 28, 72, 70, 8) + R("l", 28, 86, 50, 4)
            + R("l", 178, 14, 4, 92, 2) + R("a", 178, 40, 4, 26, 2))


def wf_video():
    return R("b", 24, 14, 152, 92, 6) + '<path class="h" d="M92 46 L92 74 L116 60 Z"/>'


def wf_map():
    return (R("b", 16, 16, 100, 88, 5) + C("a", 66, 56, 6) + R("h", 128, 26, 50, 8) + lines(128, 44, 54, 3)
            + R("l", 128, 82, 40, 4))


def wf_footer():
    cols = "".join(R("h", 16 + i * 46, 30, 26, 5) + lines(16 + i * 46, 44, 32, 3, 9, 0.7) for i in range(4))
    return cols + R("l", 16, 88, 168, 1.5, 0.75) + R("l", 16, 98, 60, 4) + R("l", 150, 98, 34, 4)


def wf_generic():
    return R("h", 16, 24, 80, 9) + lines(16, 44, 168, 4)


WIRES = {
    "hero": wf_hero, "hero-center": wf_hero_center, "hero-media": wf_hero_media, "logos": wf_logos,
    "text": wf_text, "problem": wf_problem, "features": wf_features, "split": wf_split,
    "steps": wf_steps, "showcase": wf_showcase, "stats": wf_stats, "testimonial": wf_testimonial,
    "pricing": wf_pricing, "comparison": wf_comparison, "faq": wf_faq, "cta": wf_cta, "form": wf_form,
    "team": wf_team, "articles": wf_articles, "scene": wf_scene, "video": wf_video, "map": wf_map,
    "footer": wf_footer, "generic": wf_generic,
}


def wire(kind: str, title: str = "") -> str:
    fn = WIRES.get(kind, wf_generic)
    label = f'<title>{e(title)}</title>' if title else ""
    hidden = "" if title else ' aria-hidden="true"'
    return f'<svg class="wf" viewBox="0 0 200 120" role="img"{hidden}>{label}{fn()}</svg>'


# --------------------------------------------------------------------------
# Page parts
# --------------------------------------------------------------------------

def render_mast(spec: dict) -> str:
    brief = spec.get("brief", {})
    facts = []

    def fact(label, value, cls=""):
        vals = [str(v) for v in as_list(value)]
        if vals:
            c = f' class="{cls}"' if cls else ""
            facts.append(f"<div><dt>{e(label)}</dt><dd{c}>{e(' · '.join(vals))}</dd></div>")

    scope = brief.get("scope", "")
    fact("What we are building", SCOPE_LABEL.get(scope, scope), "scope")
    fact("The site's job", brief.get("purpose"))
    fact("Who it is for", brief.get("audience"))
    fact("The one action we want", brief.get("primary_action"))
    fact("Second action", brief.get("secondary_action"))
    fact("Languages", brief.get("languages"))
    fact("Tone and feel", brief.get("tone"))
    fact("Built with", brief.get("stack"))
    fact("Who edits it later", brief.get("editing"))
    for extra in as_list(brief.get("more")):
        fact(extra.get("label", ""), extra.get("value"))
    tagline = f'<p class="lede">{e(spec["tagline"])}</p>' if spec.get("tagline") else ""
    date = f' · {e(spec["date"])}' if spec.get("date") else ""
    return (f'<header class="mast" id="brief"><div class="wrap"><p class="kind">Website blueprint{date}</p>'
            f'<h1>{e(spec.get("project", "Website"))}</h1>{tagline}'
            f'<dl class="facts">{"".join(facts)}</dl></div></header>')


def render_research(spec: dict) -> str:
    research = spec.get("research") or {}
    findings, refs = as_list(research.get("findings")), as_list(research.get("references"))
    if not findings and not refs:
        return ""
    fhtml = ""
    for f in findings:
        src = ""
        if f.get("source"):
            name = e(f["source"])
            src = (f'<p class="src">Source: <a href="{e(f["url"])}" rel="noopener">{name}</a></p>'
                   if f.get("url") else f'<p class="src">Source: {name}</p>')
        detail = f'<p>{e(f["detail"])}</p>' if f.get("detail") else ""
        fhtml += f'<li><div><h3>{e(f.get("title", ""))}</h3>{detail}{src}</div></li>'
    rhtml = ""
    for r in refs:
        name = e(r.get("name", ""))
        link = f'<a href="{e(r["url"])}" rel="noopener">{name}</a>' if r.get("url") else name
        frm = f'<span class="from">{e(r["source"])}</span>' if r.get("source") else ""
        rows = ""
        if r.get("take"):
            rows += f'<dt class="take">We take</dt><dd>{e(r["take"])}</dd>'
        if r.get("leave"):
            rows += f'<dt>We leave</dt><dd>{e(r["leave"])}</dd>'
        rhtml += f'<article class="ref sheet"><header><h3>{link}</h3>{frm}</header><dl>{rows}</dl></article>'
    left = f'<div><p class="subhead">Best practice for this kind of site</p><ol class="findings">{fhtml}</ol></div>' if fhtml else ""
    right = f'<div><p class="subhead">Sites we looked at</p><div class="refs">{rhtml}</div></div>' if rhtml else ""
    intro = e(research.get("summary", "What works for this kind of site, and the sites we borrowed ideas from. Ideas only: nothing is copied."))
    return (f'<section class="block" id="research"><div class="wrap"><h2>What the research says</h2>'
            f'<p class="lede">{intro}</p><div class="research{"" if left and right else " one"}">{left}{right}</div></div></section>')


def node_html(node: dict, page_ids: set, small: bool = False) -> str:
    title = e(node.get("title", ""))
    path = f'<span class="path">{e(node["path"])}</span>' if node.get("path") else ""
    job = f'<div class="job">{e(node["job"])}</div>' if node.get("job") else ""
    act = f'<div class="act">{e(node["cta"])}</div>' if node.get("cta") else ""
    tags = ""
    if node.get("count"):
        count = str(node["count"])
        tags += f'<span class="tag count">{"×" + e(count) if count.isdigit() else e(count)}</span>'
    if node.get("template"):
        tags += f'<span class="tag">{e(node["template"])}</span>'
    if str(node.get("phase", "1")) not in ("1", ""):
        tags += '<span class="tag later">Later</span>'
    if is_anchor(node):
        tags += '<span class="tag">part of the page</span>'
    for t in as_list(node.get("tags")):
        tags += f'<span class="tag">{e(t)}</span>'
    tags = f'<div class="tags">{tags}</div>' if tags else ""
    inner = f'<div class="t"><span>{title}</span>{path}</div>{job}{act}{tags}'
    pid = node.get("page") or node.get("id")
    if pid and pid in page_ids:
        return f'<a class="node" href="#pages" data-page="page-{e(slug(pid))}">{inner}</a>'
    return f'<div class="node">{inner}</div>'


def twigs(children: list, page_ids: set) -> str:
    if not children:
        return ""
    items = "".join(f'<li>{node_html(c, page_ids, True)}{twigs(as_list(c.get("children")), page_ids)}</li>'
                    for c in children)
    return f'<ul class="twigs">{items}</ul>'


def render_nav_preview(nav: dict) -> str:
    if not nav:
        return ""
    items = ""
    for item in as_list(nav.get("items")):
        if isinstance(item, dict):
            kids = ", ".join(str(c.get("label", c) if isinstance(c, dict) else c) for c in as_list(item.get("children")))
            small = f"<small>{e(kids)}</small>" if kids else ""
            items += f'<span class="item">{e(item.get("label", ""))}{" ▾" if kids else ""}{small}</span>'
        else:
            items += f'<span class="item">{e(item)}</span>'
    cta = f'<span class="cta">{e(nav["cta"])}</span>' if nav.get("cta") else ""
    note = f'<p class="navnote">{e(nav["note"])}</p>' if nav.get("note") else ""
    return ('<p class="subhead" style="margin-top:28px">The menu visitors will see</p>'
            '<div class="navprev sheet" style="margin-top:8px"><div class="chrome" aria-hidden="true"><i></i><i></i><i></i></div>'
            f'<div class="menu"><span class="logo">{e(nav.get("logo", "Logo"))}</span>{items}{cta}</div></div>{note}')


def render_sitemap(spec: dict, page_ids: set) -> str:
    sm = spec.get("sitemap") or {}
    root = sm.get("root")
    if not root:
        return ""
    l1 = as_list(root.get("children"))
    stack = len(l1) > 6
    branches = "".join(
        f'<div class="branch">{node_html(c, page_ids)}{twigs(as_list(c.get("children")), page_ids)}</div>' for c in l1)
    cls = "tree sheet" + (" has-l1" if l1 else "") + (" stack" if stack else "")
    l1html = f'<div class="l1" style="--cols:{max(len(l1), 1)}">{branches}</div>' if l1 else ""
    util = ""
    if sm.get("utility"):
        lis = "".join(
            f'<li><strong>{e(u.get("title", ""))}</strong> <span class="path">{e(u.get("path", ""))}</span>'
            f'{"<br><span>" + e(u["job"]) + "</span>" if u.get("job") else ""}</li>' for u in sm["utility"])
        util = f'<div class="utility"><p class="subhead">Small pages every site needs</p><ul>{lis}</ul></div>'
    nav = spec.get("navigation") or {}
    foot = ""
    if nav.get("footer"):
        cols = "".join(
            f'<div><strong>{e(g.get("heading", ""))}</strong><ul>'
            + "".join(f"<li>{e(l)}</li>" for l in as_list(g.get("links"))) + "</ul></div>"
            for g in nav["footer"])
        foot = f'<div class="footmap"><p class="subhead">Footer</p><div class="cols">{cols}</div></div>'
    total = count_pages(root) + len(as_list(sm.get("utility")))
    later = count_pages(root, later_only=True)
    count_line = f'{total} page type{"s" if total != 1 else ""} in total' + (f', {later} planned for later' if later else "")
    legend = (f'<div class="legend"><span>{count_line}.</span><span>The coloured line on a page is the action it leads to.</span>'
              '<span>×N means one design reused for N items.</span>'
              + ('<span>Click a page to see its sections.</span>' if page_ids else "") + '</div>')
    intro = e(sm.get("summary", "Every page has one job and leads to one action. Nothing is here just to fill the menu."))
    langs = ""
    if sm.get("languages"):
        bits = "".join(
            f'<li><strong>{e(l.get("name", ""))}</strong> <span class="path">{e(l.get("path", ""))}</span>'
            f'{" <span>(default)</span>" if l.get("default") else ""}</li>' for l in sm["languages"])
        langs = (f'<div class="langs"><p class="subhead">Every page exists in each language, at its own address</p>'
                 f'<ul>{bits}</ul></div>')
    return (f'<section class="block" id="sitemap"><div class="wrap"><h2>Site map</h2><p class="lede">{intro}</p>'
            f'{render_nav_preview(nav)}'
            f'<div class="{cls}"><div class="root">{node_html(root, page_ids)}</div>{l1html}{langs}{util}{foot}</div>'
            f'{legend}</div></section>')


def is_anchor(node: dict) -> bool:
    return str(node.get("path", "")).startswith("#")


def count_pages(node: dict, later_only: bool = False) -> int:
    is_later = str(node.get("phase", "1")) not in ("1", "")
    n = (1 if is_later else 0) if later_only else 1
    if is_anchor(node):
        n = 0
    return n + sum(count_pages(c, later_only) for c in as_list(node.get("children")))


def render_pages(spec: dict) -> str:
    pages = as_list(spec.get("pages"))
    if not pages:
        return ""
    tabs = ""
    if len(pages) > 1:
        tabs = '<div class="tabs" role="tablist" aria-label="Pages">' + "".join(
            f'<button role="tab" data-page="page-{e(slug(p.get("id") or p.get("title", i)))}" '
            f'aria-selected="{"true" if i == 0 else "false"}">{e(p.get("title", "Page"))}</button>'
            for i, p in enumerate(pages)) + "</div>"
    body = ""
    for i, p in enumerate(pages):
        pid = "page-" + slug(p.get("id") or p.get("title", i))
        secs = as_list(p.get("sections"))
        rows, mini = "", ""
        for n, s in enumerate(secs, 1):
            sid = f"{pid}-s{n}"
            kind = s.get("type", "generic")
            content = "".join(f"<li>{e(c)}</li>" for c in as_list(s.get("content")))
            content = f"<ul>{content}</ul>" if content else ""
            job = f'<p class="job">{e(s["job"])}</p>' if s.get("job") else ""
            note = f'<p class="note">{e(s["note"])}</p>' if s.get("note") else ""
            meta = ""
            for label, key in (("Action", "cta"), ("Proof it uses", "proof"), ("Motion", "motion"), ("On phones", "mobile")):
                if s.get(key):
                    meta += f"<div><dt>{label}</dt><dd>{e(s[key])}</dd></div>"
            meta = f'<dl class="sec-meta">{meta}</dl>' if meta else '<div class="sec-meta"></div>'
            fold = '<p class="fold">First screen, before any scrolling</p>' if n == 1 else ""
            rows += (f'<li class="sec" id="{sid}"><div class="sec-n">{n}</div>'
                     f'<div><div class="sec-wire">{wire(kind)}</div>{fold}</div>'
                     f'<div class="sec-body"><h3>{e(s.get("name", ""))}</h3>{job}{content}{note}</div>{meta}</li>')
            mini += f'<a href="#{sid}" title="{n}. {e(s.get("name", ""))}">{wire(kind, str(n) + ". " + s.get("name", ""))}</a>'
        path = f'<span class="path">{e(p["path"])}</span>' if p.get("path") else ""
        goal = f'<p class="page-goal">{e(p["goal"])}</p>' if p.get("goal") else ""
        hidden = "" if i == 0 else " hidden"
        body += (f'<div class="page" id="{pid}"{hidden}><div class="page-head"><h3 style="font-size:1.3rem">'
                 f'{e(p.get("title", "Page"))}</h3>{path}<span class="path">{len(secs)} sections</span></div>{goal}'
                 f'<div class="archwrap"><aside class="mini" aria-label="The whole page at a glance">'
                 f'<div class="frame">{mini}</div><p>The whole page, top to bottom</p></aside>'
                 f'<ol class="arch">{rows}</ol></div></div>')
    intro = e(spec.get("pages_summary", "Each section answers one question a visitor has, in the order they ask it. "
                       "The drawings show the layout idea, not the final design."))
    return (f'<section class="block" id="pages"><div class="wrap"><h2>Page sections</h2><p class="lede">{intro}</p>'
            f'{tabs}{body}</div></section>')


def render_closing(spec: dict) -> str:
    cols = ""

    def col(title, items, cls="list"):
        nonlocal cols
        items = as_list(items)
        if not items:
            return
        lis = ""
        for it in items:
            if isinstance(it, dict):
                why = f'<span>{e(it["why"])}</span>' if it.get("why") else ""
                lis += f'<li><div>{e(it.get("text", ""))}{why}</div></li>'
            else:
                lis += f"<li><div>{e(it)}</div></li>"
        cols += f'<div><h3>{e(title)}</h3><ul class="{cls}">{lis}</ul></div>'

    col("Decisions already made", spec.get("decisions"))
    col("What we need from you", spec.get("needs"), "list check")
    col("How it will be built", spec.get("build"))
    nxt = spec.get("next") or ("Tell me what to change, or say “approved” and I start building. "
                               "Nothing is built until you approve this page.")
    block = f'<div class="cols3">{cols}</div>' if cols else ""
    return (f'<section class="block" id="next"><div class="wrap"><h2>Before we build</h2>{block}'
            f'<div class="next"><h3>Next step</h3><p>{e(nxt)}</p></div></div></section>')


# --------------------------------------------------------------------------
# Best-practice checks (printed, never fatal)
# --------------------------------------------------------------------------

def lint(spec: dict) -> list[str]:
    w = []
    brief = spec.get("brief", {})
    unknown(spec, "top", "blueprint", w)
    unknown(brief, "brief", "brief", w)
    unknown(spec.get("research"), "research", "research", w)
    unknown(spec.get("navigation"), "navigation", "navigation", w)
    unknown(spec.get("sitemap"), "sitemap", "sitemap", w)
    for key in ("purpose", "audience", "primary_action", "scope"):
        if not brief.get(key):
            w.append(f"brief.{key} is empty: the whole structure hangs on it.")
    if brief.get("scope") and brief["scope"] not in SCOPE_LABEL:
        w.append(f'brief.scope should be one of {", ".join(SCOPE_LABEL)}.')
    nav = spec.get("navigation") or {}
    if len(as_list(nav.get("items"))) > 6:
        w.append("More than 6 menu items: visitors stop reading menus past 5 to 6. Group or cut.")
    if nav and not nav.get("cta"):
        w.append("The menu has no action button. The primary action should be reachable from every screen.")
    if not as_list((spec.get("research") or {}).get("references")):
        w.append("No reference sites recorded. Do the research step before drawing the structure.")
    root = (spec.get("sitemap") or {}).get("root")
    if not root:
        w.append("sitemap.root is missing.")
    else:
        def walk(n, depth):
            unknown(n, "node", f'sitemap page "{n.get("title")}"', w)
            if not n.get("job") and not is_anchor(n):
                w.append(f'Page "{n.get("title")}" has no job. If it has no job, it should not exist.')
            if depth > 2:
                w.append(f'Page "{n.get("title")}" is more than 2 levels deep: hard to find.')
            for c in as_list(n.get("children")):
                walk(c, depth + 1)
        walk(root, 0)
    pages = as_list(spec.get("pages"))
    if not pages:
        w.append("No pages with sections. At least the landing/home page needs its section list.")
    for p in pages:
        secs = as_list(p.get("sections"))
        name = p.get("title", "page")
        unknown(p, "page", f'page "{name}"', w)
        if not secs:
            w.append(f'"{name}" has no sections.')
            continue
        if not str(secs[0].get("type", "")).startswith("hero"):
            w.append(f'"{name}": the first section is not a hero. The first screen must say what this is and what to do.')
        if not secs[0].get("cta"):
            w.append(f'"{name}": the first screen has no action.')
        if not any(s.get("type") in ("cta", "form") for s in secs[-3:]):
            w.append(f'"{name}": no closing call to action or form near the end.')
        if len(secs) > 11:
            w.append(f'"{name}" has {len(secs)} sections. Past about 10, merge or cut the weakest.')
        if len(secs) >= 7 and not any(s.get("cta") for s in secs[1:-2]):
            w.append(f'"{name}": the action appears only at the top and the bottom. Bring it back mid-page, '
                     "after the proof or the offer.")
        for s in secs:
            unknown(s, "section", f'"{name}" > "{s.get("name")}"', w)
            if s.get("type") == "pricing" and not s.get("proof"):
                w.append(f'"{name}" > "{s.get("name")}": prices are facts. Put where they come from in "proof" '
                         '(for example "price list from the owner") or say in "note" that they are still owed.')
            if not s.get("job"):
                w.append(f'"{name}" > "{s.get("name")}": no visitor question (job). Why is this section here?')
            if s.get("type") in PROOF_TYPES and not s.get("proof"):
                w.append(f'"{name}" > "{s.get("name")}": proof section with no real source named. '
                         "Never invent logos, numbers or quotes: name the source or drop the section.")
            if s.get("type") and s["type"] not in WIRES:
                w.append(f'"{name}" > "{s.get("name")}": unknown type "{s["type"]}" (drawn as generic).')
        kinds = [s.get("type") for s in secs]
        for a, b in zip(kinds, kinds[1:]):
            if a == b and a not in ("split", "text", "generic"):
                w.append(f'"{name}": two "{a}" sections in a row. Vary the rhythm.')
    return w


def build(spec: dict) -> str:
    page_ids = {p.get("id") for p in as_list(spec.get("pages")) if p.get("id")}
    parts = [render_mast(spec), render_research(spec), render_sitemap(spec, page_ids), render_pages(spec),
             render_closing(spec)]
    links = [("brief", "Brief")]
    if (spec.get("research") or {}).get("findings") or (spec.get("research") or {}).get("references"):
        links.append(("research", "Research"))
    if (spec.get("sitemap") or {}).get("root"):
        links.append(("sitemap", "Site map"))
    if spec.get("pages"):
        links.append(("pages", "Page sections"))
    links.append(("next", "Next step"))
    bar = "".join(f'<a href="#{i}">{t}</a>' for i, t in links)
    foot = "Blueprint made with the best-practise-website skill. Layout drawings are schematic."
    page = TEMPLATE.read_text(encoding="utf-8")
    for key, value in (("{{LANG}}", e(spec.get("lang", "en"))), ("{{DIR}}", e(spec.get("dir", "ltr"))),
                       ("{{TITLE}}", e(spec.get("project", "Website"))), ("{{BARLINKS}}", bar),
                       ("{{BODY}}", "\n".join(p for p in parts if p)), ("{{FOOT}}", foot)):
        page = page.replace(key, value)
    return page


def find_chrome() -> str | None:
    candidates = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                  "/Applications/Chromium.app/Contents/MacOS/Chromium",
                  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
    for c in candidates:
        if Path(c).exists():
            return c
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"):
        found = shutil.which(name)
        if found:
            return found
    return None


def take_shots(page: Path) -> None:
    """Quick look for the author: a desktop and a phone-width picture of the page.

    Headless Chrome will not lay a page out narrower than 500 px, so the phone
    picture is 500 px wide. The pictures are tall and may end in empty space.
    """
    chrome = find_chrome()
    if not chrome:
        print("No Chrome or Chromium found: open the page in a browser to check it instead.")
        return
    for label, size in (("desktop", "1320,6400"), ("phone", "500,9600")):
        shot = page.with_name(f"{page.stem}-{label}.png")
        subprocess.run([chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--window-size={size}",
                        f"--screenshot={shot}", page.resolve().as_uri()],
                       check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
        print(f"Screenshot: {shot}" if shot.exists() else f"Could not take the {label} screenshot.")


def main() -> int:
    ap = argparse.ArgumentParser(description="Build the website blueprint page from blueprint.json")
    ap.add_argument("spec", nargs="?", help="path to blueprint.json")
    ap.add_argument("-o", "--out", help="output .html (default: beside the spec)")
    ap.add_argument("--open", action="store_true", help="open the page in the browser when done")
    ap.add_argument("--shots", action="store_true",
                    help="also save desktop and phone screenshots beside the page (needs Chrome or Chromium)")
    ap.add_argument("--types", action="store_true", help="list the section wireframe types and exit")
    args = ap.parse_args()
    if args.types:
        print("\n".join(sorted(WIRES)))
        return 0
    if not args.spec:
        ap.error("give the path to blueprint.json")
    src = Path(args.spec).expanduser()
    try:
        spec = json.loads(src.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        print(f"Cannot read {src}: {err}", file=sys.stderr)
        return 1
    out = Path(args.out).expanduser() if args.out else src.with_suffix(".html")
    out.write_text(build(spec), encoding="utf-8")
    warnings = lint(spec)
    print(f"Wrote {out}")
    if warnings:
        print(f"\n{len(warnings)} best-practice warning(s):")
        for item in warnings:
            print(f"  - {item}")
    else:
        print("No best-practice warnings.")
    if args.shots:
        take_shots(out)
    if args.open:
        opener = "open" if sys.platform == "darwin" else "xdg-open"
        subprocess.run([opener, str(out)], check=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
