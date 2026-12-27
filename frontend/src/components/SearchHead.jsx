import { useContext, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { StoreContext } from "../Context/StoreContext";
import { metadata, pages } from "../lib/searchPages";

export default function SearchHead() {
  const { pathname } = useLocation();
  const { food_list, imgUrl } = useContext(StoreContext);
  const path = pathname.replace(/\/+$/, "") || "/";
  const id = path.match(/^\/food\/([a-f0-9]{24})$/i)?.[1];
  const dish = id && food_list.find(item => item._id === id);
  const image = dish && imgUrl(dish.image);
  useEffect(() => {
    const page = pages.find(item => item.path === path);
    const data = metadata(page || (dish && {
      path, label:dish.name, title:dish.name+" | Apna Baithak, Lucknow",
      description:"See portions, prices and availability for "+dish.name+" at Apna Baithak in Eldeco City, Lucknow.",
      images:/^(https:\/\/|\/)/.test(image) ? [[dish.name,image]] : [],
    }));
    document.title = data.title;
    document.head.querySelectorAll("[data-search]").forEach(node => node.remove());
    for (const [tag,attributes,content] of data.tags) {
      const element = document.createElement(tag);
      element.dataset.search = "";
      for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
      if (content) element.textContent = content;
      document.head.append(element);
    }
  },[path,dish,image]);
  return null;
}
