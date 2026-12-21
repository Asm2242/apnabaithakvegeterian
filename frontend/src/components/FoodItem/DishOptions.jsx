import { useContext } from "react";
import PropTypes from "prop-types";
import { StoreContext } from "../../Context/StoreContext";
import Icon from "../Icon";

export function Extras({food,names,select}) {
  if (!food.extras?.length) return null;
  return <fieldset className="dish-extras"><legend>Extras per portion</legend>
    {food.extras.map(({name,price}) => <label key={name}>
      <input type="checkbox" checked={names.includes(name)} onChange={event =>
        select(event.target.checked ? [...names,name] : names.filter(n=>n!==name))}/>
      <span>{name}</span><b>{price ? "+₹" + price : "Free"}</b>
    </label>)}
  </fieldset>;
}
Extras.propTypes={food:PropTypes.object.isRequired,names:PropTypes.array.isRequired,select:PropTypes.func.isRequired};

export function Facts({food}) {
  if (!food.prepMinutes && !food.serving && !food.spice) return null;
  return <div className="dish-facts">
    {food.prepMinutes && <span><Icon name="clock" size={14}/> {food.prepMinutes} min prep</span>}
    {food.serving && <span>{food.serving}</span>}
    {food.spice && <span>{food.spice}</span>}
  </div>;
}
Facts.propTypes={food:PropTypes.object.isRequired};

export function StockButton({id}) {
  const {stockIds,watchStock,watchBusy} = useContext(StoreContext);
  const active = stockIds.includes(id);
  return <button type="button" className="stock-button" disabled={watchBusy}
    aria-pressed={active} onClick={()=>watchStock(id,!active)}>
    <Icon name={active?"check":"bell"} size={16}/>{active?"Alert on":"Notify me"}
  </button>;
}
StockButton.propTypes={id:PropTypes.string.isRequired};
