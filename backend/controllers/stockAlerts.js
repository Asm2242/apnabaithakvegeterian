import mongoose from "mongoose";
import Food from "../models/foodModel.js";
import Message from "../models/customerMessageModel.js";
import { sendCustomerPush } from "../utils/customerPush.js";

const schema = new mongoose.Schema({
  customerId: {type:mongoose.Schema.Types.ObjectId, required:true},
  dish: {type:mongoose.Schema.Types.ObjectId, required:true, index:true}
});
schema.index({customerId:1,dish:1},{unique:true});
const Watch = mongoose.model("stockWatch",schema);

export async function stockAlerts(req,res) {
  const customerId = req.user._id;
  try {
    if (req.method === "POST") {
      const {dish,enabled} = req.body;
      if (!mongoose.isObjectIdOrHexString(dish) || typeof enabled !== "boolean")
        return res.status(400).json({success:false});
      if (enabled) {
        if (!await Food.exists({_id:dish, available:false}))
          return res.json({success:false,message:"Availability changed. Refresh the menu."});
        await Watch.updateOne({customerId,dish},{$setOnInsert:{customerId,dish}},{upsert:true});
        if (!await Food.exists({_id:dish, available:false})) {
          await Watch.deleteOne({customerId,dish});
          return res.json({success:false,message:"Availability changed. Refresh the menu."});
        }
      } else await Watch.deleteOne({customerId,dish});
    }
    return res.set("Cache-Control","no-store").json({success:true,ids:await Watch.distinct("dish",{customerId})});
  } catch { res.status(503).json({success:false}); }
}

export async function restocked(dish,name,send = sendCustomerPush) {
  const watches = await Watch.find({dish}).lean();
  if (!watches.length) return;
  const body = name + " is back on the menu. Check availability before ordering.";
  await Message.insertMany(watches.map(({customerId}) => ({
    customerId,from:"restaurant",kind:"update",subject:"Back in stock",body
  })));
  await Watch.deleteMany({_id:{$in:watches.map(w => w._id)}});
  await send({customerId:{$in:watches.map(w=>w.customerId)}},{
    title:"Back at Apna Baithak",body,url:"/food/"+dish,tag:"stock-"+dish
  });
}
