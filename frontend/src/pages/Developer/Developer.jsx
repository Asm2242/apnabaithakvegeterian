import { Link } from "react-router-dom";
import "./Developer.css";

const apps = [
  ["Customer storefront", "Browse dishes and sizes, place orders, track deliveries, and manage reviews and messages."],
  ["Restaurant admin", "Manage the menu, coupons, customer messages, review placement, and order dispatch."],
  ["Rider workspace", "View assignments, confirm pickups, navigate to customers, share GPS, and record payments."],
];

const specs = [
  ["Web apps", "React, Vite, React Router"],
  ["API", "Node.js, Express"],
  ["Database", "MongoDB with Mongoose"],
  ["Hosting", "Vercel for the web apps and Render for the API"],
  ["Payments", "Razorpay and cash on delivery"],
  ["Maps and tracking", "Leaflet, device geolocation, and road routing"],
  ["Notifications", "Opt-in Web Push through a service worker"],
];

export default function Developer() {
  return (
    <div className="developer-page">
      <header className="developer-hero">
        <div>
          <Link className="developer-back" to="/about">About Apna Baithak</Link>
          <h1>Developer &amp; website specs</h1>
          <p>A restaurant ordering platform for customers, kitchen staff, and delivery riders in Lucknow.</p>
        </div>
        <div className="developer-credit"><span>Designed and developed by</span><strong>ASM</strong></div>
      </header>
      <section aria-labelledby="developer-apps">
        <h2 id="developer-apps">The three web apps</h2>
        <div className="developer-apps">
          {apps.map(([title, detail]) => <article key={title}><h3>{title}</h3><p>{detail}</p></article>)}
        </div>
      </section>
      <section className="developer-specs" aria-labelledby="developer-stack">
        <h2 id="developer-stack">Technical specifications</h2>
        <dl>{specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>
      <a className="developer-source" href="https://github.com/Asm2242/apnabaithakvegeterian">View source on GitHub</a>
    </div>
  );
}
