import { useRef, useState } from "react";
import Icon from "./Icon";
import PropTypes from "prop-types";
import "./Registration.css";

const number = "22726101004089";

export default function Registration({ badge = false }) {
  const dialog = useRef(null);
  const [label, setLabel] = useState("Copy number");
  async function copy() {
    try {
      await navigator.clipboard.writeText(number);
      setLabel("Copied");
    } catch { setLabel("Select the number above to copy it"); }
  }
  return <div className="fbo">
    <button type="button" aria-haspopup="dialog" className={badge ? "fbo-badge" : ""}
      onClick={() => {setLabel("Copy number");dialog.current.showModal();}}>
      {badge && <Icon name="check" size={17}/>}
      {badge ? "FSSAI Registered" : "FSSAI Reg. " + number}
      <Icon name="right" size={14}/>
    </button>
    <dialog ref={dialog} aria-label="FSSAI registration" onClick={event=>{
      if (event.target === dialog.current) dialog.current.close();
    }}>
      <div>
        <button type="button" className="fbo-exit" aria-label="Close registration" onClick={()=>dialog.current.close()}>×</button>
        <h2>FSSAI registration</h2>
        <p>Apna Baithak Restaurant · Eldeco City, Lucknow</p>
        <strong>{number}</strong>
        <p>Business categories on the certificate<br/>Retailer, Food Vending Agencies</p>
        <p>Issued 21 Oct 2026 · Fee paid through 20 Oct 2027</p>
        <p>Enter the registration number in the official FoSCoS search to check its current status.</p>
        <button type="button" onClick={copy} aria-live="polite">{label}</button>
        <a href="https://foscos.fssai.gov.in/advance-fbo-search" target="_blank" rel="noreferrer">Verify on FoSCoS <Icon name="external" size={16}/></a>
      </div>
    </dialog>
  </div>;
}
Registration.propTypes = {badge:PropTypes.bool};
