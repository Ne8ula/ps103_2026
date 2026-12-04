"""Static, unscaled details for the relationships described in a spoken tip."""
from math import sin, pi

from PIL import Image, ImageDraw, ImageFont
from pydantic import BaseModel, Field

from .schematics import BLUE, INK, LIGHT, PAPER


DESCRIPTIONS = {
    "tape_grip": "A loop of tape around a fingertip contacts the backing plate and helps hold it in place.",
    "plate_bow": "In side view, the snug plate stays flat. With the center overtightened, its outer ends bow away from the panel.",
    "wiper_seat": "The wiper mount rests on the top ledge and meets the side stop. Both contact surfaces are highlighted.",
    "nozzle_gap": "Viewed from above, the nozzle path runs through the gap between two rows of raised wiper nubs.",
}

class Point(BaseModel):
    x: int = Field(ge=0, le=100)
    y: int = Field(ge=0, le=100)


class Outline(BaseModel):
    points: list[Point] = Field(min_length=2, max_length=32)
    highlight: bool
    label: str


class TipSketch(BaseModel):
    outlines: list[Outline] = Field(min_length=1, max_length=16)
    alt: str


def render_line_study(sketch, dest):
    """Draw a tip-specific schematic from bounded geometry, using the shared palette."""
    canvas = Image.new("RGB", (960,460), PAPER)
    pen = ImageDraw.Draw(canvas)
    labels = []
    for outline in sketch.outlines:
        points = [(120+p.x*7.2,126+p.y*2.8) for p in outline.points]
        pen.line(points, fill=BLUE if outline.highlight else INK,
                 width=4 if outline.highlight else 3, joint="curve")
        if outline.label.strip():
            labels.append((points[0],outline.label.strip()))
    labels = sorted(labels[:2],key=lambda pair:pair[0][0])
    for i,((x,y),text) in enumerate(labels):
        end = 480 if len(labels)==1 else (240 if i==0 else 720)
        pen.line([(x,y),(end,90),(end+26,90)],fill=BLUE,width=2)
        pen.ellipse((x-4,y-4,x+4,y+4),fill=BLUE)
        font = ImageFont.load_default(size=32)
        if pen.textlength(text,font=font)>420:
            font = ImageFont.load_default(size=max(12,int(32*420/pen.textlength(text,font=font))))
        pen.text((end,68),text,anchor="mm",fill=INK,font=font)
    canvas.resize((768,368), Image.Resampling.LANCZOS).save(dest,quality=94)
    return {"file":dest.name, "alt":sketch.alt}


def render_tip_detail(kind, dest):
    canvas = Image.new("RGB", (960, 460), PAPER)
    pen = ImageDraw.Draw(canvas)
    font = ImageFont.load_default(size=32)

    def part(points, ink=INK):
        pen.polygon(points, fill=PAPER)
        pen.line([*points, points[0]], fill=ink, width=3, joint="curve")

    def label(text, x, y):
        pen.text((x, y), text, fill=INK, font=font, anchor="mm")

    def leader(points):
        x, y = points[0]
        pen.line(points, fill=BLUE, width=2)
        pen.ellipse((x-4, y-4, x+4, y+4), fill=BLUE)

    if kind == "tape_grip":
        # Side view: the tape wraps the finger, with an exposed contact patch above it.
        pen.rounded_rectangle((116,236,655,328), radius=46, fill=PAPER, outline=INK, width=3)
        pen.arc((561,242,651,281), 182, 342, fill=LIGHT, width=2)
        pen.arc((390,226,430,342), 294, 54, fill=LIGHT, width=2)
        pen.arc((400,232,443,336), 304, 49, fill=LIGHT, width=2)
        part([(476,236),(530,233),(546,328),(490,329)], BLUE)
        part([(356,207),(723,188),(761,205),(395,224)])
        part([(395,224),(761,205),(761,220),(395,239)])
        pen.line([(476,235),(531,232)], fill=BLUE, width=5)
        label("Backing plate", 725, 91)
        leader([(670,206),(710,116),(756,116)])
        label("Tape loop", 299, 375)
        leader([(505,292),(425,372),(386,372)])
        label("Fingertip",739,338)
        leader([(646,295),(681,317),(703,317)])
    elif kind == "plate_bow":
        for center, bowed in [(254,False),(706,True)]:
            label("Overtightened" if bowed else "Snug", center, 99)
            pen.rectangle((center-162,254,center+162,269), outline=LIGHT, width=3)
            edge = [(center+x,round(238-(37 if bowed else 0)*sin(x*pi/300)**2))
                    for x in range(-150,151,3)]
            part(edge+[(x,y+15) for x,y in reversed(edge)])
            pen.line(edge, fill=BLUE, width=4)
            pen.rectangle((center-7,239,center+7,270),fill=PAPER,outline=INK,width=2)
            pen.rounded_rectangle((center-25,270,center+25,283),radius=5,fill=PAPER,outline=INK,width=3)
        label("Ends stay flat",254,364)
        label("Ends lift",706,364)
        leader([(139,250),(193,334),(227,334)])
        leader([(843,214),(798,334),(757,334)])
    elif kind == "wiper_seat":
        # Section through the seat; only the two bearing surfaces carry color.
        part([(248,154),(275,154),(275,254),(746,254),(746,278),(248,278)], LIGHT)
        part([(275,190),(598,190),(634,204),(634,232),(551,232),
              (551,254),(275,254)])
        for x in range(294,594,28):
            pen.rounded_rectangle((x,177,x+14,190),radius=3,outline=INK,width=2)
        pen.line([(275,192),(275,254),(551,254)], fill=BLUE, width=5)
        label("Side stop",186,84)
        leader([(275,216),(170,114),(139,114)])
        label("Top ledge",667,363)
        leader([(501,254),(578,337),(633,337)])
    elif kind == "nozzle_gap":
        pen.rounded_rectangle((143,142,818,328),radius=20,outline=LIGHT,width=3)
        for y in [183,288]:
            for x in range(191,799,76):
                pen.ellipse((x-19,y-19,x+19,y+19),outline=INK,width=3)
                pen.ellipse((x-12,y-12,x+12,y+12),outline=LIGHT,width=2)
        pen.line([(186,235),(777,235)],fill=BLUE,width=4)
        pen.line([(760,224),(777,235),(760,246)],fill=BLUE,width=4)
        pen.ellipse((457,211,505,259),fill=PAPER,outline=BLUE,width=3)
        pen.ellipse((475,229,487,241),fill=BLUE)
        label("Nozzle path",539,71)
        leader([(481,235),(597,99),(634,99)])
        label("Wiper nubs",262,389)
        leader([(267,288),(326,361),(359,361)])
    else:
        raise ValueError(f"Unknown glossary detail: {kind}")

    canvas.resize((768,368), Image.Resampling.LANCZOS).save(dest,quality=94)
    return {"file":dest.name, "alt":DESCRIPTIONS[kind]}
