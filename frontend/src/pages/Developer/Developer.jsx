import { Link } from "react-router-dom";
import "./Developer.css";

const features = [
  ["Online ordering", "Let customers browse your menu, choose portion sizes, and order for delivery or takeaway."],
  ["Checkout and offers", "Give customers saved addresses, online payment, cash on delivery, and coupon discounts."],
  ["Live delivery tracking", "Let customers follow order progress and see the rider’s location during delivery."],
  ["Restaurant dashboard", "Update dishes, prices and availability, manage discounts, and assign delivery orders."],
  ["Rider tools", "Give riders a pickup queue, directions to customers, and tools to record deliveries and payments."],
  ["Customer engagement", "Send updates and gift coupons, receive messages, and feature selected reviews on your homepage."],
];

const enquiry = encodeURIComponent("Hi ASM! I saw the Apna Baithak website and would like to discuss a website for my business.");

export default function Developer() {
  return (
    <div className="developer-page">
      <header className="developer-hero">
        <div>
          <Link className="developer-back" to="/about">About Apna Baithak</Link>
          <h1>A website that takes orders for your restaurant</h1>
          <p>See how Apna Baithak lets customers order online and helps its team manage deliveries.</p>
        </div>
        <div className="developer-credit"><span>Designed and developed by</span><strong>ASM</strong></div>
      </header>
      <a className="developer-studio-card" href="https://makewebiteapnabaithak.vercel.app/">
        <div><h2>ASM Studio</h2><p>Explore animated website designs and compare three plans for your business.</p></div>
        <span>Visit ASM Studio</span>
      </a>
      <section aria-labelledby="developer-apps">
        <h2 id="developer-apps">Features you can have for your business</h2>
        <div className="developer-apps">
          {features.map(([title, detail]) => <article key={title}><h3>{title}</h3><p>{detail}</p></article>)}
        </div>
      </section>
      <section className="developer-enquiry">
        <div><h2>Want a website for your business?</h2><p>Tell us what you sell and how you take orders today.</p></div>
        <a className="developer-contact" href={`https://wa.me/919454999442?text=${enquiry}`}>Discuss your website on WhatsApp</a>
      </section>
    </div>
  );
}
