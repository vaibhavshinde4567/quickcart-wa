import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Copy, Link2, MessageCircle, Pencil, Plus, ShoppingBag, Store, Trash2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { jsPDF } from "jspdf";
import { createWhatsAppUrl, decodeCatalog, encodeCatalog, formatRupees, type Product, type ShopCatalog } from "./lib/catalog";
import { loadDraft, saveDraft } from "./lib/drafts";

const blank: ShopCatalog = { version: 1, shopName: "", whatsapp: "", products: [] };

export default function App() {
  const [shopName, setShopName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [upiId, setUpiId] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [buyer, setBuyer] = useState<ShopCatalog | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState(false);
  const [draftReady, setDraftReady] = useState(false);

  useEffect(() => {
    const data = decodeCatalog(window.location.hash);
    if (data) setBuyer(data);
    void loadDraft().then(draft => {
      if (draft) { setShopName(draft.shopName); setWhatsapp(draft.whatsapp); setUpiId(draft.upiId); setProducts(draft.products); }
      setDraftReady(true);
    });
  }, []);
  useEffect(() => {
    if (!draftReady || buyer) return;
    const timeout = window.setTimeout(() => {
      void saveDraft({ shopName, whatsapp, upiId, products, savedAt: Date.now() });
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [draftReady, buyer, shopName, whatsapp, upiId, products]);
  const total = useMemo(() => buyer ? buyer.products.reduce((sum, p) => sum + p.pricePaise * (qty[p.id] || 0), 0) : 0, [buyer, qty]);

  function addProduct() {
    const n = name.trim();
    const p = Number(price);
    if (!n || !Number.isFinite(p) || p < 0 || p > 10000000) { setMessage("Enter a product name and valid price."); return; }
    const product: Product = { id: editingId || crypto.randomUUID(), name: n.slice(0, 80), pricePaise: Math.round(p * 100), description: description.trim().slice(0, 100) || undefined };
    if (editingId) { setProducts(old => old.map(item => item.id === editingId ? product : item)); setMessage("Product updated."); }
    else { setProducts(old => [...old, product]); setMessage("Product added."); }
    setEditingId(null); setName(""); setPrice(""); setDescription("");
  }

  function createLink() {
    if (shopName.trim().length < 2) { setMessage("Enter your shop name."); return; }
    if (!/^\d{10}$/.test(whatsapp)) { setMessage("Enter a valid 10-digit WhatsApp number without +91."); return; }
    if (upiId.trim() && !/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]{2,}$/.test(upiId.trim())) { setMessage("Check the UPI ID format, or leave it blank."); return; }
    if (!products.length) { setMessage("Add at least one product."); return; }
    try {
      const catalog: ShopCatalog = { ...blank, shopName: shopName.trim(), whatsapp, upiId: upiId.trim() || undefined, products };
      const url = window.location.origin + window.location.pathname + "#" + encodeCatalog(catalog);
      setLink(url); setMessage("Your storefront link is ready.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not create link."); }
  }

  const upiPaymentLink = buyer?.upiId && total > 0
    ? "upi://pay?pa=" + encodeURIComponent(buyer.upiId) + "&pn=" + encodeURIComponent(buyer.shopName) + "&am=" + (total / 100).toFixed(2) + "&cu=INR&tn=" + encodeURIComponent("QuickCart order")
    : "";

  function downloadBill() {
    if (!buyer || total <= 0) return;
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text("QuickCart WA", 18, 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text("Order estimate", 18, 29);
    doc.setFontSize(14);
    doc.text(buyer.shopName, 18, 42);
    doc.setFontSize(10);
    doc.text("Date: " + new Date().toLocaleString("en-IN"), 18, 50);
    doc.text("Status: Awaiting seller confirmation", 18, 57);
    let y = 72;
    doc.setFont("helvetica", "bold");
    doc.text("Item", 18, y);
    doc.text("Qty", 130, y);
    doc.text("Amount", 190, y, { align: "right" });
    y += 7;
    doc.setFont("helvetica", "normal");
    buyer.products.filter(item => (qty[item.id] || 0) > 0).forEach(item => {
      const line = item.name.slice(0, 42);
      doc.text(line, 18, y);
      doc.text(String(qty[item.id]), 130, y);
      doc.text("INR " + (item.pricePaise * qty[item.id] / 100).toFixed(2), 190, y, { align: "right" });
      y += 8;
      if (y > 260) { doc.addPage(); y = 20; }
    });
    doc.setFont("helvetica", "bold");
    doc.text("Total: INR " + (total / 100).toFixed(2), 190, y + 8, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("This is an order estimate, not a tax invoice or payment receipt.", 18, y + 20);
    doc.text("Confirm availability, delivery charges and payment with the seller.", 18, y + 26);
    doc.save("quickcart-order-estimate.pdf");
  }

  function sendOrder() {
    if (!buyer || total <= 0) return;
    const lines = buyer.products.filter(p => (qty[p.id] || 0) > 0).map(p => "- " + p.name + " x " + qty[p.id] + " = " + formatRupees(p.pricePaise * qty[p.id]));
    const text = ["Hello " + buyer.shopName + "! I'd like to place an order:", "", ...lines, "", "Total: " + formatRupees(total), "Please confirm availability and delivery details."].join("\n");
    window.open(createWhatsAppUrl(buyer.whatsapp, text), "_blank", "noopener,noreferrer");
  }

  if (buyer) return <main className="min-h-screen bg-paper px-4 py-8 sm:px-6"><div className="mx-auto max-w-3xl"><Brand/><section className="mt-8 rounded-3xl border border-line bg-white p-6 shadow-soft sm:p-8"><div className="mb-6 flex items-center gap-4"><div className="grid h-14 w-14 place-items-center rounded-2xl bg-mint text-forest"><Store size={26}/></div><div><p className="text-xs font-bold uppercase tracking-widest text-forest">Welcome to</p><h1 className="text-3xl font-bold text-ink">{buyer.shopName}</h1><p className="text-sm text-slate-500">Choose what you'd like to order.</p></div></div><div className="space-y-3">{buyer.products.map(p => <article key={p.id} className="flex items-center justify-between gap-4 rounded-2xl border border-line p-4"><div><h2 className="font-semibold text-ink">{p.name}</h2>{p.description && <p className="text-sm text-slate-500">{p.description}</p>}<p className="mt-1 font-semibold text-forest">{formatRupees(p.pricePaise)}</p></div><div className="flex items-center gap-3"><button className="qty-btn" aria-label="Decrease quantity" onClick={() => setQty(q => ({...q,[p.id]:Math.max(0,(q[p.id]||0)-1)}))}>−</button><b>{qty[p.id]||0}</b><button className="qty-btn" aria-label="Increase quantity" onClick={() => setQty(q => ({...q,[p.id]:Math.min(99,(q[p.id]||0)+1)}))}>+</button></div></article>)}</div><div className="mt-6 rounded-2xl bg-paper p-5"><div className="flex justify-between"><span className="text-slate-600">Order total</span><strong className="text-2xl">{formatRupees(total)}</strong></div><button className="primary-btn mt-4 w-full justify-center py-4 disabled:opacity-40" disabled={total<=0} onClick={sendOrder}><MessageCircle size={18}/> Send order on WhatsApp <ArrowRight size={18}/></button><button className="secondary-btn mt-2 w-full justify-center" disabled={total<=0} onClick={downloadBill}>Download order estimate (PDF)</button><p className="mt-3 text-center text-xs text-slate-500">Your order opens in WhatsApp. The seller confirms it with you.</p>{upiPaymentLink && <div className="mt-5 border-t border-line pt-5"><p className="text-sm font-semibold">Pay using any UPI app</p><div className="mt-3 flex flex-col items-center rounded-xl bg-white p-4"><QRCodeSVG value={upiPaymentLink} size={160}/><p className="mt-2 text-xs text-slate-500">Scan to pay {formatRupees(total)}</p><a className="secondary-btn mt-3" href={upiPaymentLink}>Open UPI app</a></div><p className="mt-2 text-xs leading-5 text-slate-500">Check the payee name and amount in your UPI app before paying. QuickCart cannot verify payments; confirm with the seller.</p></div>}</div></section><p className="mt-5 text-center text-xs text-slate-400">Powered by QuickCart WA</p></div></main>;

  return <main className="min-h-screen bg-paper px-4 py-7 sm:px-6 sm:py-10"><div className="mx-auto max-w-6xl"><header className="mb-10 flex items-center justify-between"><Brand/><span className="rounded-full border border-line bg-white px-3 py-1.5 text-xs text-slate-500">Free · No monthly fee</span></header><section className="mb-8 grid gap-7 lg:grid-cols-[1.15fr_.85fr] lg:items-end"><div><span className="rounded-full bg-mint px-3 py-1.5 text-xs font-bold tracking-wider text-forest">MADE FOR SMALL BUSINESSES</span><h1 className="mt-5 max-w-2xl text-4xl font-bold leading-tight tracking-tight text-ink sm:text-6xl">Your shop, <span className="text-forest">ready to share.</span></h1><p className="mt-4 max-w-xl leading-7 text-slate-600">Create a product catalog, share one link, and receive neatly formatted orders on WhatsApp.</p></div><div className="rounded-3xl border border-line bg-white p-5 shadow-soft"><p className="font-semibold">How it works</p><div className="mt-4 grid grid-cols-3 gap-3">{[["01","Add products"],["02","Share your link"],["03","Get orders"]].map(([n,t])=><div key={n} className="rounded-xl bg-paper p-3"><b className="text-xs text-forest">{n}</b><p className="mt-2 text-sm font-medium">{t}</p></div>)}</div></div></section>
  <div className="grid gap-6 lg:grid-cols-[1fr_360px]"><section className="rounded-3xl border border-line bg-white p-5 shadow-soft sm:p-7"><div className="mb-6 flex items-center justify-between"><div><p className="section-kicker">SET UP YOUR STORE</p><h2 className="mt-1 text-2xl font-bold">Shop details</h2></div><Store className="text-forest"/></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Shop name"><input className="field" placeholder="e.g. Maya's Bakehouse" value={shopName} onChange={e=>setShopName(e.target.value)} maxLength={80}/></Field><Field label="WhatsApp number"><input className="field" inputMode="numeric" placeholder="10-digit number" value={whatsapp} onChange={e=>setWhatsapp(e.target.value.replace(/\D/g,"").slice(0,10))}/></Field><div className="sm:col-span-2"><Field label="UPI ID (optional)"><input className="field" placeholder="yourname@upi" value={upiId} onChange={e=>setUpiId(e.target.value.slice(0,100))}/></Field><p className="mt-1 text-xs text-slate-400">Never enter a UPI PIN here. Payment verification is not supported.</p></div></div><div className="my-7 border-t border-line"/><div className="mb-4 flex items-center justify-between"><div><p className="section-kicker">YOUR CATALOG</p><h2 className="mt-1 text-xl font-bold">Products <span className="text-sm text-slate-400">({products.length})</span></h2></div><span className="rounded-full bg-paper px-3 py-1 text-xs text-slate-500">INR · saved on this device</span></div><div className="grid gap-3 sm:grid-cols-[1fr_130px]"><input className="field" placeholder="Product name" value={name} onChange={e=>setName(e.target.value)} maxLength={80}/><input className="field" type="number" min="0" step="0.01" placeholder="Price (₹)" value={price} onChange={e=>setPrice(e.target.value)}/></div><div className="mt-3 flex gap-3"><input className="field" placeholder="Short description (optional)" value={description} onChange={e=>setDescription(e.target.value)} maxLength={100}/><button className="primary-btn shrink-0" onClick={addProduct}>{editingId ? <Check size={18}/> : <Plus size={18}/>} {editingId ? "Save" : "Add"}</button></div><div className="mt-5 space-y-2">{products.map(p=><div key={p.id} className="flex items-center justify-between rounded-xl border border-line px-4 py-3"><div className="min-w-0"><p className="truncate font-medium">{p.name}</p><p className="text-sm text-slate-500">{formatRupees(p.pricePaise)}{p.description ? " · "+p.description : ""}</p></div><div className="flex shrink-0 gap-1"><button className="icon-btn text-forest" aria-label={"Edit "+p.name} onClick={()=>{setEditingId(p.id);setName(p.name);setPrice((p.pricePaise/100).toFixed(2));setDescription(p.description||"");setMessage("Edit the product details, then save changes.");}}><Pencil size={16}/></button><button className="icon-btn" aria-label={"Remove "+p.name} onClick={()=>{setProducts(old=>old.filter(x=>x.id!==p.id));if(editingId===p.id){setEditingId(null);setName("");setPrice("");setDescription("");}}}><Trash2 size={17}/></button></div></div>)}</div><button className="primary-btn mt-6 w-full justify-center py-3.5" onClick={createLink}><Link2 size={18}/> Create my store link <ArrowRight size={18}/></button>{message && <p role="status" className="mt-3 text-sm text-forest">{message}</p>}{link && <div className="mt-5 rounded-2xl border border-forest/20 bg-mint/50 p-4"><div className="flex items-center gap-2 font-semibold text-forest"><Check size={18}/> Store link created</div><p className="mt-3 break-all rounded-lg bg-white p-3 text-xs text-slate-600">{link}</p><div className="mt-3 flex flex-wrap gap-2"><button className="primary-btn" onClick={()=>{void navigator.clipboard.writeText(link);setCopied(true);}}><Copy size={16}/>{copied?"Copied":"Copy link"}</button><a className="secondary-btn" href={link} target="_blank" rel="noreferrer">Preview store</a></div><div className="mt-4 flex justify-center rounded-xl bg-white p-4"><QRCodeSVG value={link} size={144}/></div><p className="mt-2 text-center text-xs text-slate-500">Scan to open your storefront.</p></div>}</section>
  <aside className="space-y-5"><div className="rounded-3xl bg-ink p-6 text-white shadow-soft"><span className="text-xs font-semibold tracking-widest text-white/60">LIVE PREVIEW</span><div className="mt-6 grid h-12 w-12 place-items-center rounded-2xl bg-white/10"><ShoppingBag size={23}/></div><h3 className="mt-4 text-2xl font-bold">{shopName||"Your shop name"}</h3><p className="mt-1 text-sm text-white/55">{products.length} products in your catalog</p><div className="mt-6 space-y-3">{products.slice(0,4).map(p=><div key={p.id} className="flex justify-between gap-3 border-t border-white/10 pt-3 text-sm"><span className="truncate text-white/75">{p.name}</span><b>{formatRupees(p.pricePaise)}</b></div>)}</div><p className="mt-6 rounded-xl bg-white/10 p-3 text-xs leading-5 text-white/60">Customers choose products and send their order directly to your WhatsApp.</p></div><div className="rounded-3xl border border-line bg-white p-5"><p className="font-semibold">Built for simple selling</p><ul className="mt-3 space-y-2 text-sm text-slate-600">{["No customer app install needed","Share catalog by link or QR","Order details arrive in WhatsApp","No QuickCart commission"].map(t=><li key={t} className="flex gap-2"><Check size={16} className="text-forest"/>{t}</li>)}</ul></div></aside></div><footer className="mt-10 border-t border-line py-6 text-center text-xs text-slate-400">QuickCart WA · Simple tools for independent sellers.</footer></div></main>;
}

function Brand(){return <div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-forest text-white"><ShoppingBag size={18}/></div><span className="text-lg font-bold tracking-tight text-ink">quickcart<span className="text-forest">.wa</span></span></div>;}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>{children}</label>;}
