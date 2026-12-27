import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Icon from "../../components/Icon";
import { services } from "./menuPromos";
import "./HomeServices.css";

export default function HomeServices() {
  const { hash, key } = useLocation();
  const [choices, setChoices] = useState({});
  useEffect(() => {
    const service = services.find(s => s.to === "/" + hash);
    if (service) {
      const card = document.getElementById(service.id);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "center" });
    }
  }, [hash, key]);

  return <section className="home-section home-equipment" aria-labelledby="equipment-heading">
    <h2 id="equipment-heading">Home services in Eldeco City</h2>
    <p>Choose an option to ask about pricing and availability on WhatsApp.</p>
    <div className="equipment-grid">
      {services.map(({ id, art, label }) => {
        const choice = choices[id] || "New";
        const message = "Hi Apna Baithak! Please share prices and availability for " + label + " (" + choice + ") in Eldeco City.";
        return <article key={id} id={id} tabIndex={-1} aria-label={label}>
          <img src={art} alt="" loading="lazy" width="96" height="96"/>
          <h3>{label}</h3>
          <fieldset aria-label={label + " options"}>
            {["New","Second-hand","Rent"].map(option => <label key={option}>
              <input type="radio" name={id} value={option} checked={choice === option}
                onChange={() => setChoices(current => ({ ...current, [id]: option }))}/>
              <span>{option}</span>
            </label>)}
          </fieldset>
          <a href={"https://wa.me/919454999442?text=" + encodeURIComponent(message)}
            target="_blank" rel="noopener noreferrer" aria-label={"Send Enquiry for " + label + " (" + choice + ") on WhatsApp"}>
            Send Enquiry <Icon name="external" size={17}/>
          </a>
        </article>;
      })}
    </div>
  </section>;
}
