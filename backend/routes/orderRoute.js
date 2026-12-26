import { getHome } from "../controllers/homeController.js";
import express from 'express';
import authMiddleware, { adminAuth } from '../middleware/auth.js';
import { checkDelivery, listOrderAlerts, listOrders, placeOrder,updateStatus,userOrders, verifyOrder, markFailed, retryPayment, trackOrder, setMissingDeliveryPin, getConfig } from '../controllers/orderController.js';
import { createRequest, myRequests, listRequests, resolveRequest } from '../controllers/requestController.js';

const orderRouter = express.Router();

orderRouter.get("/alerts", adminAuth, listOrderAlerts);
orderRouter.get("/list",adminAuth,listOrders);
// public config (online payment on/off) — checkout reads it without login
orderRouter.get("/config",getConfig);
orderRouter.get("/home",getHome);
orderRouter.post("/delivery-zone",checkDelivery);
orderRouter.post("/userorders",authMiddleware,userOrders);
orderRouter.post("/place",authMiddleware,placeOrder);
orderRouter.post("/status",adminAuth,updateStatus);
orderRouter.post("/verify",authMiddleware,verifyOrder);
orderRouter.post("/failed",authMiddleware,markFailed);
orderRouter.post("/retry",authMiddleware,retryPayment);
orderRouter.get("/track/:id",authMiddleware,trackOrder);
orderRouter.patch("/track/:id/pin",authMiddleware,setMissingDeliveryPin);
// customer requests (cancel / change / remove) + admin handling
orderRouter.post("/request",authMiddleware,createRequest);
orderRouter.get("/requests/:orderId",authMiddleware,myRequests);
orderRouter.get("/requests",adminAuth,listRequests);
orderRouter.post("/request/resolve",adminAuth,resolveRequest);

export default orderRouter;
