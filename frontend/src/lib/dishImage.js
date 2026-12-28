import widths from "./imageWidths.js";

export function dishImage(url,sizes="(max-width: 640px) 46vw, (max-width: 980px) 31vw, 300px") {
  const bundled = "/dishes/"+url.split("/images/").pop()+".webp";
  const path = url.includes("/images/") && widths[bundled] ? bundled : url.replace(/^https:\/\/apnabaithak\.com(?=\/)/,"");
  const dimensions = widths[path];
  if (dimensions) {
    const src = path.replace(/\.jpg$/,".webp");
    const [width,small] = dimensions;
    return width<=small ? {src} : {src,sizes,srcSet:`/small${src} ${small}w, ${src} ${width}w`};
  }
  const cloud = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)v/;
  if (cloud.test(url)) {
    const variant = w => url.replace(cloud,`$1c_limit,w_${w},q_auto,f_webp/v`);
    return {src:variant(640),sizes,srcSet:[320,480,640,960].map(w=>variant(w)+" "+w+"w").join(", ")};
  }
  return {src:url};
}
