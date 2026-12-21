import { rateLimit } from '../middleware/rateLimit.js';
import express from 'express';
import feedbackModel from '../models/feedbackModel.js';
import { adminAuth } from '../middleware/auth.js';

const feedbackRouter = express.Router();

// POST /api/feedback — customer submits (public)
feedbackRouter.post('/', rateLimit({windowMs:60000,max:5}), async (req, res) => {
    try {
        const { name, phone, rating, message } = req.body;
        if (!message || !String(message).trim()) {
            return res.json({ success: false, message: 'Please write your feedback' });
        }
        // Older clients did not tell customers their name and message would be public.
        const publish = req.body.publish === true;
        const publicName = typeof name === 'string' ? name.trim().slice(0,40) : '';
        if (publish && (!publicName || /@|(?:\d[ .()+-]*){8}/.test(publicName + ' ' + message))) {
            return res.json({success:false,message:'Enter your name and remove any phone numbers or email addresses.'});
        }
        await new feedbackModel({
            showOnFeedback: publish,
            publicName: publish ? publicName : undefined,
            name: String(name || 'Guest').trim().slice(0, 40) || 'Guest',
            phone: String(phone || '').replace(/\D/g, '').slice(-10),
            rating: Math.min(5, Math.max(1, Number(rating) || 5)),
            message: String(message).trim().slice(0, 600)
        }).save();
        res.json({ success: true, published:publish, message: publish ? 'Your feedback is live!' : 'Thank you! Your feedback reached the kitchen.' });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: 'Could not send feedback' });
    }
});

// Only admin-selected feedback appears on the homepage. Contact details stay in the admin inbox.
feedbackRouter.get('/featured', async (_req, res) => {
    try {
        const data = await feedbackModel.find({ showOnHome: true })
            .select('publicName rating message createdAt').sort({ createdAt: -1, _id: -1 }).limit(8).lean();
        res.json({ success: true, data });
    } catch {
        res.status(500).json({ success: false, message: 'Could not load featured feedback' });
    }
});

feedbackRouter.get('/feed', async (req, res) => {
    const page = Math.min(1000, Math.max(1, parseInt(req.query.page, 10) || 1));
    try {
        const rows = await feedbackModel.find({ $or: [{ showOnFeedback: true }, { showOnHome: true }] })
            .select('publicName rating message createdAt').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(21).lean();
        res.json({ success: true, data: rows.slice(0, 20), more: rows.length > 20 });
    } catch {
        res.status(500).json({ success: false, message: 'Could not load feedback' });
    }
});

feedbackRouter.patch('/:id/placement', adminAuth, async (req, res) => {
    const changes = Object.fromEntries(['showOnHome', 'showOnFeedback']
        .filter((key) => typeof req.body[key] === 'boolean').map((key) => [key, req.body[key]]));
    if (!Object.keys(changes).length) return res.status(400).json({ success: false });
    try {
        const row = await feedbackModel.findByIdAndUpdate(req.params.id, { $set: changes }, { new: true })
            .select('showOnHome showOnFeedback');
        if (!row) return res.status(404).json({ success: false });
        res.json({ success: true, showOnHome: row.showOnHome, showOnFeedback: row.showOnFeedback });
    } catch {
        res.status(400).json({ success: false });
    }
});

// GET /api/feedback — admin list
feedbackRouter.get('/', adminAuth, async (req, res) => {
    try {
        const list = await feedbackModel.find({}).sort({ createdAt: -1 }).limit(200);
        res.json({ success: true, data: list });
    } catch (error) {
        res.json({ success: false, message: 'Error' });
    }
});

// POST /api/feedback/seen — admin marks as read
feedbackRouter.post('/seen', adminAuth, async (req, res) => {
    try {
        await feedbackModel.findByIdAndUpdate(req.body.id, { seen: true });
        res.json({ success: true });
    } catch (error) {
        res.json({ success: false, message: 'Error' });
    }
});

// POST /api/feedback/delete — admin removes
feedbackRouter.post('/delete', adminAuth, async (req, res) => {
    try {
        await feedbackModel.findByIdAndDelete(req.body.id);
        res.json({ success: true });
    } catch (error) {
        res.json({ success: false, message: 'Error' });
    }
});

export default feedbackRouter;