import userModel from "../models/userModel.js";

const fieldFor = itemId => typeof itemId === "string" && /^[a-f0-9]{24}__[A-Za-z0-9 +()\-]{1,60}$/i.test(itemId)
  ? `cartData.${itemId}` : null;

// A single atomic document update makes guest migration safe to retry after a
// lost response. The key is remembered with the increment in the same write.
const mergeCart = async (req,res) => {
  const {items, mergeKey} = req.body;
  if(typeof mergeKey !== "string" || !/^[a-f0-9]{32}$/.test(mergeKey) ||
     !items || typeof items !== "object" || Array.isArray(items))
    return res.status(400).json({success:false,message:"Invalid cart merge"});
  const entries=Object.entries(items);
  if(!entries.length || entries.length>50 || entries.some(([key,qty])=>!fieldFor(key) || !Number.isSafeInteger(qty) || qty<1 || qty>50))
    return res.status(400).json({success:false,message:"Invalid cart items"});
  const increments=Object.fromEntries(entries.map(([key,qty])=>[fieldFor(key),qty]));
  try {
    const changed=await userModel.updateOne({_id:req.body.userId,active:true,cartMergeKeys:{$ne:mergeKey}},
      {$inc:increments,$push:{cartMergeKeys:{$each:[mergeKey],$slice:-20}}});
    if(!changed.matchedCount){
      const user=await userModel.findById(req.body.userId).select("active cartMergeKeys");
      if(!user?.active)return res.status(404).json({success:false,message:"Account unavailable"});
      if(!user.cartMergeKeys.includes(mergeKey))return res.status(503).json({success:false,message:"Cart merge unavailable"});
    }
    res.json({success:true});
  } catch {res.status(503).json({success:false,message:"Cart merge failed"});}
};

const addToCart = async (req,res) => {
  const field=fieldFor(req.body.itemId);
  if(!field)return res.status(400).json({success:false,message:"Invalid cart item"});
  try{
    const user=await userModel.findOneAndUpdate({_id:req.body.userId,active:true},{ $inc:{[field]:1} },{new:true,projection:{[field]:1}});
    if(!user)return res.status(404).json({success:false,message:"Account unavailable"});
    res.json({success:true,message:"Added to cart"});
  }catch{res.status(503).json({success:false,message:"Cart update failed"});}
};
const removeFromCart = async (req,res) => {
  const field=fieldFor(req.body.itemId);
  if(!field)return res.status(400).json({success:false,message:"Invalid cart item"});
  const scope={_id:req.body.userId,active:true};
  try{
    const reduced=await userModel.updateOne({...scope,[field]:{$gt:1}},{$inc:{[field]:-1}});
    if(!reduced.modifiedCount) await userModel.updateOne({...scope,[field]:1},{$unset:{[field]:""}});
    res.json({success:true,message:"Cart updated"});
  }catch{res.status(503).json({success:false,message:"Cart update failed"});}
};
const getCart = async (req,res) => {
  try{
    const user=await userModel.findById(req.body.userId).select("cartData active");
    if(!user?.active)return res.status(404).json({success:false,message:"Account unavailable"});
    res.set("Cache-Control","no-store").json({success:true,cartData:user.cartData||{}});
  }catch{res.status(503).json({success:false,message:"Could not load cart"});}
};
export {addToCart,removeFromCart,getCart,mergeCart};
