"use client";
import {useState, useRef, type ReactNode} from "react";
import {Menu, X} from "lucide-react";

export function AdminMenu({children}:{children:ReactNode}) {
  const [open,setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return <div className="admin-menu" onKeyDown={event=>{
    if(open && event.key==="Escape"){setOpen(false);toggle.current?.focus();}
  }}>
    <button type="button" ref={toggle} className="admin-menu-button" aria-expanded={open}
      aria-controls="admin-links" onClick={()=>setOpen(!open)}>
      {open ? <X size={18}/> : <Menu size={18}/>} Menü
    </button>
    <nav id="admin-links" aria-label="Yönetim bölümleri" data-open={open}
      onClick={event=>{if(event.target instanceof Element && event.target.closest("a"))setOpen(false);}}>
      {children}
    </nav>
  </div>;
}
