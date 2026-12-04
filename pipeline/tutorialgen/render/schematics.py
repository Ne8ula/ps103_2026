"""Unscaled assembly studies. Ink shows structure; cobalt marks the contact under study."""
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PAPER = "#fafaf8"
INK = "#3e4245"
LIGHT = "#969a9b"
BLUE = "#1854a4"
GRID = 6


def draw_frame(kind, progress):
    # Draft at twice the output resolution to retain fine edges on small screens.
    canvas = Image.new("RGB", (1280, 720), PAPER)
    pen = ImageDraw.Draw(canvas)
    front = kind in ("align_holes", "drill_guide", "seat_plate", "wiper_fit")

    def project(point):
        x, y, z = point
        if front:
            u, v = 329 + 1.46*x - .77*z, 183 + .18*x - 1.14*y + .48*z
        else:
            u, v = 322 + 1.32*x - .86*y, 226 + .32*x + .51*y - z
        return round(2*u), round(2*v)

    def path(points, ink=INK, width=2):
        pen.line([project(pt) for pt in points], fill=ink, width=width, joint="curve")

    def face(points, ink=INK):
        pen.polygon([project(pt) for pt in points], fill=PAPER)
        path([*points, points[0]], ink)

    def slab(x, y, z, w, h, thick, ink=INK):
        a, b, c, e = (x,y,z), (x+w,y,z), (x+w,y+h,z), (x,y+h,z)
        back = lambda p: (p[0],p[1],p[2]-thick)
        face([b,c,back(c),back(b)], ink)
        face([e,c,back(c),back(e)], ink)
        face([a,b,c,e], ink)

    def ring(x, y, z, r, ink=INK, n=48, angle=0, width=2):
        points = [(x+r*cos(angle+i*2*pi/n), y+r*sin(angle+i*2*pi/n), z) for i in range(n+1)]
        path(points, ink, width)

    def ease(t):
        t = max(0, min(t, 1))
        return t*t*(3-2*t)

    def callout(point, label, right=False):
        px, py = project(point)
        end = 968 if right else 280
        top = 140 if right else 100
        pen.line([(px,py),(end,top),(end+(70 if right else -70),top)], fill=BLUE, width=2)
        pen.ellipse((px-4,py-4,px+4,py+4), fill=BLUE)
        pen.text((end,top-9), label, fill=INK, font=ImageFont.load_default(size=34),
                 anchor="ls" if right else "rs")

    p = ease(progress)
    if kind == "lift_cover":
        slab(-118,-78,-5,236,156,37,LIGHT)
        slab(-106,-67,-4,212,134,3,LIGHT)
        z = 1+86*p
        for x,y in [(-115,-75),(115,75)]:
            path([(x,y,0),(x,y,z)], LIGHT, 1)
        slab(-115,-75,z,230,150,4)
        path([(-115,75,z),(115,75,z)], BLUE, 3)
        callout((-96,74,z), "Glass cover")
    elif kind in ("filament_feed", "filament_pull"):
        # A cutaway shows the direction through the feed opening, without implying
        # a particular internal drive assembly or a measured extraction distance.
        feed = kind == "filament_feed"
        font = ImageFont.load_default(size=38)
        for side in (-1, 1):
            outline = [(640+side*x, y) for x,y in [(14,240),(136,240),(136,425),(64,425),
                                                    (64,456),(18,505),(14,505)]]
            pen.polygon(outline, fill="#f0f1ef", outline=INK, width=4)
        if feed:
            bottom = 370 + 137 * min(p*2,1)
            tail = max(0,p*2-1)
            pen.line([(640,72),(640,bottom)],fill=BLUE,width=9)
            if tail:
                pen.line([(640,507),(640,507+75*tail),(640+34*tail,507+102*tail)],fill=BLUE,width=6)
        else:
            bottom = 475 - 285*p
            pen.line([(640,62),(640,bottom)],fill=BLUE,width=9)
            pen.ellipse((634,bottom-6,646,bottom+6), fill=BLUE)
        direction = 1 if feed else -1
        arrow_y = 155 + direction*28*p
        pen.line([(710,arrow_y-32*direction),(710,arrow_y+32*direction)],fill=BLUE,width=5)
        pen.line([(695,arrow_y+17*direction),(710,arrow_y+32*direction),(725,arrow_y+17*direction)],fill=BLUE,width=5)
        pen.text((470,128),"Filament",anchor="rm",font=font,fill=INK)
        pen.line([(482,130),(568,130),(630,105)],fill=LIGHT,width=3)
        pen.text((840,440),"Nozzle",font=font,fill=INK)
        pen.line([(829,466),(744,466),(684,484)],fill=LIGHT,width=3)
    elif kind == "align_holes":
        slab(-137,-40,0,274,80,14,LIGHT)
        # The template registers against the panel before the holes are drilled.
        x, y = 30*(1-p), 12*(1-p)
        slab(-86+x,-22+y,5,172,44,5)
        for at in [-67,0,67]:
            ring(at+x,y,5.5,4.5)
        path([(-86+x,-22+y,5),(86+x,-22+y,5)],BLUE,3)
        callout((75+x,-22+y,5), "Template edge", True)
    elif kind == "drill_guide":
        slab(-108,-40,0,216,80,12,LIGHT)
        slab(-79,-23,6,158,46,6)
        for at in [-56,0,56]:
            ring(at,0,6.2,5,BLUE if at==0 else LIGHT)
        tip = 53-48*p
        face([(-3,0,tip+56),(3,0,tip+56),(3,0,tip+5),(0,0,tip),(-3,0,tip+5)])
        for h in range(9,54,7):
            path([(-3,0,tip+h),(3,0,tip+h+4)],LIGHT)
        slab(-9,-8,tip+72,18,16,16)
        slab(-14,-12,tip+90,28,24,18)
        callout((4,0,6), "Guide hole", True)
    elif kind == "clear_debris":
        slab(-126,-34,0,252,68,13,LIGHT)
        for y in [-18,-15,22,25]:
            path([(-125,y,1),(125,y,1)],LIGHT)
        at = -90+181*p
        for i in range(13):
            x,y = -79+i*13,6*sin(i)
            if x>at+3:
                path([(x-1,y,1),(x+1,y+2,1)],INK,3)
        face([(at-8,-6,7),(at+9,-6,7),(at+28,-6,74),(at+11,-6,74)])
        path([(at-8,-6,7),(at+9,-6,7)],BLUE,4)
        callout((at,-6,7), "Nozzle tip")
    elif kind == "seat_plate":
        # A cutaway through the rear panel keeps the plate and its fixed screw axis visible.
        slab(-135,-41,0,270,82,6,LIGHT)
        angle = -.13*(1-ease((progress-.12)/.60))
        def plate(x,y,z):
            return (x*cos(angle)-y*sin(angle), x*sin(angle)+y*cos(angle), z)
        corners = [(-91,-15),(85,-15),(91,-9),(91,9),(85,15),(-85,15),(-91,9)]
        for depth in [-9,-5]:
            face([plate(x,y,depth) for x,y in corners])
        for x,y in corners[1:4]:
            path([plate(x,y,-9),plate(x,y,-5)],LIGHT)
        for x in [-68,68]:
            hx,hy,hz = plate(x,0,-5)
            ring(hx,hy,hz,5.5,BLUE,width=3)
            ring(x,0,0,7,LIGHT)
        # The shank stays threaded. Only after alignment does the head turn and seat.
        seat = ease((progress-.75)/.25)
        z = 8-7*seat
        for x in [-3,3]:
            path([(x,0,-5),(x,0,z)],INK)
        ring(0,0,z,7.8,INK)
        ring(0,0,z+2.5,7.8,INK)
        ring(0,0,z+2.5,3.4,BLUE,6,-.65*seat,3)
        callout((0,0,z+2.5),"Center screw")
        callout((68,0,0),"Outside hole",True)
        # Magnified section through the fastener. The blue gap closes only after alignment.
        gap = round(21*(1-seat))
        top = 590-gap
        pen.text((94,608), "Side view", fill=INK, font=ImageFont.load_default(size=34))
        for left,right in [(330,595),(629,895)]:
            pen.rectangle((left,590,right,606),fill=PAPER,outline=LIGHT,width=2)
            pen.rectangle((left,606,right,646),fill=PAPER,outline=INK,width=2)
        pen.line([(598,top),(598,top+67),(606,top+73),(624,top+73),(626,top)],fill=INK,width=3)
        for y in range(top+17,top+65,8):
            pen.line([(598,y),(626,y+4)],fill=LIGHT,width=2)
        pen.rounded_rectangle((574,top-20,650,top),radius=8,fill=PAPER,outline=INK,width=3)
        pen.line([(574,top),(650,top)],fill=BLUE,width=3)
        if gap>2:
            pen.line([(665,top),(674,top),(674,590),(665,590)],fill=BLUE,width=3)
    elif kind == "wiper_fit":
        # Front cutaway. The screw axes stay on the rear plate as the loose carrier moves.
        slab(-125,-37,0,250,74,8,LIGHT)
        for x in range(-110,115,12):
            path([(x,24,1),(x+4,31,1)],LIGHT)
        vertical = sin(2*pi*min(progress/.50,1))
        sideways = sin(2*pi*max(0,min((progress-.50)/.47,1)))
        dx,dy = 5*sideways, 5*vertical
        slab(-72+dx,-17+dy,9,144,34,7)
        # The pad projects from the upper lip of the carrier. Show its rows of rubber nubs.
        face([(-72+dx,17+dy,8),(72+dx,17+dy,8),(72+dx,17+dy,46),(-72+dx,17+dy,46)])
        for row in range(3):
            for col in range(11):
                x = -60+col*12+dx
                z = 14+row*12
                path([(x-2,17+dy,z),(x-2,20+dy,z),(x+2,20+dy,z),(x+2,17+dy,z)],LIGHT)
        for x in [-51,51]:
            ring(x+dx,dy,9.5,9,BLUE,width=3)
            ring(x,0,10.5,3.3)
        callout((51+dx,dy,9.5),"Mounting hole",True)
        # Magnified clearance detail makes the small displacement readable on a phone.
        cx,cy=403,542
        mx,my=cx+round(16*sideways),cy-round(16*vertical)
        pen.ellipse((mx-40,my-40,mx+40,my+40),outline=BLUE,width=4)
        pen.ellipse((cx-17,cy-17,cx+17,cy+17),outline=INK,width=3)
        pen.line([(cx-7,cy),(cx+7,cy)],fill=LIGHT,width=2)
        pen.line([(cx,cy-7),(cx,cy+7)],fill=LIGHT,width=2)
        pen.text((470,cy),"Clearance at the screw",anchor="lm",fill=INK,font=ImageFont.load_default(size=32))
    elif kind == "console_home_x":
        # Reconstruct the input field and keyboard in the filmed console.
        # The demonstration shows command entry; an axis trajectory is not visible.
        screen=(120,62,1160,635)
        pen.rounded_rectangle(screen,radius=36,outline=INK,width=4)
        pen.rounded_rectangle((139,81,1141,616),radius=22,outline=LIGHT,width=2)
        pen.text((199,113),"Printer console",font=ImageFont.load_default(size=38),fill=INK)
        pen.rounded_rectangle((198,186,1080,287),radius=12,outline=BLUE,width=4)
        typed=sum(progress>=at for at in (.12,.29,.46,.64,.76))
        entry="G28 X"[:typed]
        field_font=ImageFont.load_default(size=58)
        pen.text((231,236),entry,font=field_font,fill=BLUE,anchor="lm")
        cursor=round(240+pen.textlength(entry,font=field_font))
        if progress<.92:
            pen.line([(cursor,213),(cursor,261)],fill=BLUE,width=3)
        numeric=.23<=progress<.60
        rows=("1234567890","@#$%&-+()","!?/") if numeric else ("QWERTYUIOP","ASDFGHJKL","ZXCVBNM")
        key="G28 X"[max(0,typed-1)] if typed else ""
        for row,letters in enumerate(rows):
            left=640-len(letters)*40
            y=323+row*65
            for col,letter in enumerate(letters):
                x=left+col*80
                selected=key==letter
                pen.rounded_rectangle((x,y,x+70,y+52),radius=6,outline=BLUE if selected else LIGHT,
                                      fill=BLUE if selected else PAPER,width=2)
                pen.text((x+35,y+26),letter,anchor="mm",font=ImageFont.load_default(size=29),
                         fill=PAPER if selected else INK)
        pen.rounded_rectangle((411,527,868,575),radius=6,outline=BLUE if key==" " else LIGHT,width=2)
    else:
        return None
    return canvas.resize((640,360), Image.Resampling.LANCZOS)


def render_schematic(kind, dest: Path):
    sheet = Image.new("RGB",(640*GRID,360*GRID))
    for i in range(GRID*GRID):
        frame = draw_frame(kind, i/(GRID*GRID-1))
        if frame is None:
            return None
        sheet.paste(frame, (i%GRID*640,i//GRID*360))
    sheet.save(dest, quality=91, optimize=True)
    return dest.name
