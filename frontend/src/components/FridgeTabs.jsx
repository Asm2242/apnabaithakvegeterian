import PropTypes from "prop-types";
import { groups } from "../lib/fridge";
import "./FridgeTabs.css";

export default function FridgeTabs({ active, select }) {
  return <div className="fridge-tabs" role="group" aria-label="Filter drinks and dairy">
    {groups.map(group => <button type="button" key={group} aria-pressed={group === active}
      onClick={() => select(group)}>{group}</button>)}
  </div>;
}

FridgeTabs.propTypes = { active: PropTypes.string.isRequired, select: PropTypes.func.isRequired };
