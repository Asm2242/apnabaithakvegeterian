import express from 'express';
import { loginUser, getAddress, saveAddress, listAddresses, addAddress, updateAddress, deleteAddress, useAddress } from '../controllers/userController.js';
import authMiddleware from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
const userRouter = express.Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15 });

userRouter.post("/login", authLimiter, loginUser);
userRouter.get("/address",authMiddleware,getAddress);
userRouter.post("/address",authMiddleware,saveAddress);
// multiple addresses
userRouter.get("/addresses",authMiddleware,listAddresses);
userRouter.post("/addresses",authMiddleware,addAddress);
userRouter.put("/addresses/:id",authMiddleware,updateAddress);
userRouter.delete("/addresses/:id",authMiddleware,deleteAddress);
userRouter.post("/addresses/use/:id",authMiddleware,useAddress);

export default userRouter;