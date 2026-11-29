import reviewModel from "../models/reviewModel.js";
import foodModel from "../models/foodModel.js";
import userModel from "../models/userModel.js";

// POST /api/review — customer rates a dish (login required, one per dish)
const addReview = async (req, res) => {
    try {
        const { foodId, rating, comment, photo } = req.body;
        const value = Number(rating);
        if (!Number.isInteger(value) || value < 1 || value > 5) {
            return res.json({ success: false, message: "Rating 1 se 5 ke beech do" });
        }
        let photoUpdate = {};
        if (photo !== undefined) {
            const validEncoding = typeof photo === "string" && photo.length <= 90000 && /^[A-Za-z0-9+/]+={0,2}$/.test(photo);
            const bytes = validEncoding ? Buffer.from(photo, "base64") : null;
            if (!bytes || bytes.length < 5 || bytes[0] !== 255 || bytes[1] !== 216 ||
                bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) {
                return res.status(400).json({ success: false, message: "Choose a valid JPEG photo." });
            }
            photoUpdate = { photo: bytes, hasPhoto: true };
        }
        const food = await foodModel.findById(foodId);
        if (!food) return res.json({ success: false, message: "Dish nahi mila" });
        const user = await userModel.findById(req.body.userId).select("name");

        await reviewModel.findOneAndUpdate(
            { foodId, userId: req.body.userId },
            {
                ...photoUpdate,
                userName: user?.name || "Customer",
                rating: value,
                comment: String(comment || "").trim().slice(0, 500),
                createdAt: new Date()
            },
            { upsert: true, new: true }
        );
        res.json({ success: true, message: "Review save ho gaya. Dhanyavaad!" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Review save nahi hua" });
    }
};

// GET /api/review/summary — average + count for every dish (public, one call)
const listSummaries = async (req, res) => {
    try {
        const rows = await reviewModel.find({}).select("foodId rating").lean();
        const map = {};
        for (const r of rows) {
            const key = String(r.foodId);
            if (!map[key]) map[key] = { sum: 0, count: 0 };
            map[key].sum += r.rating;
            map[key].count += 1;
        }
        const out = {};
        for (const [key, v] of Object.entries(map)) {
            out[key] = { avg: Math.round((v.sum / v.count) * 10) / 10, count: v.count };
        }
        res.json({ success: true, data: out });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
};

// GET /api/review/:foodId — reviews of one dish (public)
const listReviews = async (req, res) => {
    try {
        const all = await reviewModel.find({ foodId: req.params.foodId })
            .select("userName rating comment createdAt hasPhoto").sort({ createdAt: -1 }).limit(100).lean();
        const avg = all.length
            ? Math.round((all.reduce((s, r) => s + r.rating, 0) / all.length) * 10) / 10
            : 0;
        res.json({ success: true, data: all, avg, count: all.length });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
};

// GET /api/review/admin/all — all reviews with dish names (admin)
const adminList = async (req, res) => {
    try {
        const [flagged, recent, foods] = await Promise.all([
            reviewModel.find({ "reports.0": { $exists: true } }).select("+reports").sort({ createdAt: -1 }).limit(200).lean(),
            reviewModel.find({ "reports.0": { $exists: false } }).sort({ createdAt: -1 }).limit(200).lean(),
            foodModel.find({}).select("name").lean()
        ]);
        const rows = [...flagged, ...recent];
        const names = Object.fromEntries(foods.map((f) => [String(f._id), f.name]));
        res.json({
            success: true,
            data: rows.map(({ reports, ...review }) => ({ ...review, reportCount: reports?.length || 0, foodName: names[String(review.foodId)] || "Unknown dish" }))
        });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
};

// DELETE /api/review/:id — admin moderation
const deleteReview = async (req, res) => {
    try {
        await reviewModel.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: "Review deleted" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
};

const getReviewPhoto = async (req, res) => {
    try {
        const review = await reviewModel.findById(req.params.id).select("+photo");
        if (!review?.photo) return res.sendStatus(404);
        res.set("X-Content-Type-Options", "nosniff").type("jpeg").send(review.photo);
    } catch {
        res.sendStatus(404);
    }
};

const reportReview = async (req, res) => {
    try {
        const result = await reviewModel.updateOne(
            { _id: req.params.id, userId: { $ne: req.body.userId }, "reports.99": { $exists: false } },
            { $addToSet: { reports: req.body.userId } }
        );
        if (!result.matchedCount) return res.status(409).json({ success: false, message: "This review cannot be reported." });
        res.json({ success: true });
    } catch {
        res.status(400).json({ success: false, message: "Could not report review." });
    }
};

const dismissReviewReports = async (req, res) => {
    try {
        const result = await reviewModel.updateOne({ _id: req.params.id }, { $set: { reports: [] } });
        if (!result.matchedCount) return res.sendStatus(404);
        res.json({ success: true });
    } catch {
        res.status(400).json({ success: false });
    }
};

export { addReview, listSummaries, listReviews, deleteReview, adminList, getReviewPhoto, reportReview, dismissReviewReports };
