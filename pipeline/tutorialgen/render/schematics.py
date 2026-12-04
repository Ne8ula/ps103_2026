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
    elif kind in ("cover_out", "cover_in", "tube_out", "filament_feed", "filament_pull"):
        # The exposed toolhead, inlet collar and nozzle share one coordinate system.
        height = 89
        slab(-38,-27,height,76,52,84)
        for z in (30,37,44):
            path([(-27,25,z),(24,25,z)],LIGHT)
        slab(-12,-8,5,24,16,17)
        face([(-11,8,-12),(11,8,-12),(2,4,-25),(-2,4,-25)])
        ring(0,0,height+1,9)
        ring(0,0,height+4,9)
        ring(0,0,height+4,5,LIGHT)
        if kind in ("cover_out","cover_in"):
            travel=p if kind=="cover_out" else 1-p
            x,y,z=-35*travel,28+65*travel,height+6*travel
            slab(x-39,y,z,78,13,79)
            def vent(radius):
                return [(x+radius*cos(i*pi/24),y+13,z-39+radius*sin(i*pi/24)) for i in range(49)]
            path(vent(20))
            path(vent(16),LIGHT)
            for i in range(16):
                a=i*pi/8
                path([(x+r*cos(a),y+13,z-39+r*sin(a)) for r in (17,20)],LIGHT,1)
            path([(x-39,y+13,z),(x+39,y+13,z)],BLUE,3)
            callout((x-20,y+13,z),"Front cover")
        elif kind=="tube_out":
            bottom=height+4+47*p
            for x in (-4,4):
                path([(x,0,bottom),(x,0,bottom+27),(x+5,-2,bottom+42),(x+21,-5,bottom+56)])
            ring(0,0,bottom,4,BLUE,width=3)
            callout((0,0,bottom),"Feed tube")
            callout((8,0,height+4),"Inlet",True)
        else:
            feed=kind=="filament_feed"
            if feed:
                path([(14,-2,190),(3,0,162),(0,0,130),(0,0,height+4)],BLUE,4)
                # A fresh strand grows below the nozzle and curls onto the surface.
                strand=[(0,0,-25),(0,0,-25-48*min(1,p/.58))]
                for j in range(1,1+int(28*max(0,(p-.58)/.42))):
                    a=j*pi/15
                    strand.append((11*sin(a),8*(1-cos(a)),-73))
                path(strand,BLUE,4)
                callout(strand[-1],"Extruded strand",True)
            else:
                tip=height+4+60*p
                path([(0,0,tip),(0,0,tip+23),(5,0,tip+39),(14,-2,tip+57)],BLUE,4)
                callout((0,0,tip),"Filament tip")
                callout((8,0,height+4),"Feed opening",True)
    elif kind=="home_bed":
        # Bed rises along its vertical guides below the fixed gantry.
        z=-27+69*p
        for x,y in [(-96,45),(96,45),(0,-63)]:
            path([(x,y,-42),(x,y,119)],LIGHT)
        slab(-104,-65,z,208,116,7)
        path([(-104,51,z),(104,51,z)],BLUE,3)
        slab(-106,-16,130,212,9,6,LIGHT)
        slab(-18,-20,141,36,32,42)
        face([(-5,10,99),(5,10,99),(0,9,90)])
        callout((-85,51,z),"Build plate")
    elif kind in ("screen_on","target_260","target_190","target_220","heat_off"):
        # Use the console study's bezel, numerals and selected-key treatment.
        pen.rounded_rectangle((120,62,1160,635),radius=36,outline=INK,width=4)
        pen.rounded_rectangle((139,81,1141,616),radius=22,outline=LIGHT,width=2)
        small=ImageFont.load_default(size=30)
        large=ImageFont.load_default(size=46)
        if kind=="screen_on":
            if progress>=.25:
                pen.rounded_rectangle((185,133,533,209),radius=9,outline=BLUE,width=3)
                pen.text((217,153),"Print",font=small,fill=INK)
                for i,label in enumerate(("Nozzle","Bed","Chamber")):
                    if progress>.36+.1*i:
                        y=234+i*105
                        pen.rounded_rectangle((185,y,533,y+75),radius=9,outline=LIGHT,width=2)
                        pen.text((217,y+17),label,font=small,fill=INK)
                if progress>.6:
                    pen.rounded_rectangle((570,133,1085,519),radius=9,outline=LIGHT,width=2)
                    slab(-16,-126,8,102,81,6,LIGHT)
        else:
            digits={"target_260":"260","target_190":"190","target_220":"220","heat_off":"0"}[kind]
            pen.text((191,130),"Nozzle & Extruder",font=small,fill=INK)
            # The simplified nozzle icon sits in the left pane of the filmed display.
            pen.rounded_rectangle((307,268,397,394),radius=8,outline=INK,width=3)
            pen.line([(322,394),(342,425),(363,425),(382,394)],fill=INK,width=3)
            pen.line([(352,230),(352,268)],fill=LIGHT,width=3)
            pen.text((647,119),"Nozzle Temp",font=small,fill=INK)
            pen.rounded_rectangle((647,175,1060,255),radius=8,outline=BLUE,width=4)
            count=min(len(digits),int(progress*(len(digits)+1)))
            pen.text((852,215),digits[:count]+(" °C" if count else ""),anchor="mm",font=large,fill=BLUE)
            for j,key in enumerate("123456789 0 "):
                if key==" ":
                    continue
                x,y=647+139*(j%3),275+70*(j//3)
                selected=count>0 and progress<.94 and key==digits[count-1]
                pen.rounded_rectangle((x,y,x+125,y+58),radius=6,outline=BLUE if selected else LIGHT,
                                      fill=BLUE if selected else PAPER,width=2)
                pen.text((x+62,y+28),key,anchor="mm",font=small,fill=PAPER if selected else INK)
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
