import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import userModel from "../models/userModel.js";

//create token
const createToken = (id) => {
    return jwt.sign({id}, process.env.JWT_SECRET, { expiresIn: "7d" });
}

//login user
const loginUser = async (req,res) => {
    const {email, password} = req.body;
    try{
        const user = await userModel.findOne({ email, role: { $in: ["admin", "rider", "kitchen"] } })

        if (!user || !user.active) {
            return res.json({ success: false, message: "Invalid staff credentials" })
        }

        const isMatch = await bcrypt.compare(password, user.password)

        if(!isMatch){
            return res.json({success:false,message: "Invalid credentials"})
        }

        const token = user.role==="kitchen"?jwt.sign({id:user._id,kitchen:true},process.env.JWT_SECRET,{expiresIn:"12h"}):createToken(user._id)
        res.json({success:true,token,role:user.role,name:user.name})
    } catch (error) {
        console.log(error);
        res.json({success:false,message:"Error"})
    }
}

export { loginUser };

// saved delivery address — GET returns, POST saves (autofill next order)
const getAddress = async (req, res) => {
    try {
        const user = await userModel.findById(req.body.userId).select("savedAddress addresses checkoutContact name email phone");
        // migrate old single address into list once
        let list = user?.addresses || [];
        if (list.length === 0 && user?.savedAddress?.street) {
            list = [{ ...user.savedAddress.toObject(), label: "Home", lastUsedAt: new Date() }];
        }
        const contact = user?.checkoutContact?.fullName
            ? user.checkoutContact
            : { fullName: user?.name, email: user?.email, phone: user?.phone };
        res.json({ success: true, address: user?.savedAddress || {}, addresses: list, contact });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

const saveAddress = async (req, res) => {
    try {
        const { street, city, state, zipcode, country, landmark, flat, lat, lng, contact, mode } = req.body;
        const update = {};
        if (mode !== "takeaway") {
            const hasPin = Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
            update.savedAddress = {
                street: String(street || "").slice(0, 500),
                flat: String(flat || "").slice(0, 200),
                city: String(city || "Lucknow").slice(0, 100),
                state: String(state || "Uttar Pradesh").slice(0, 100),
                zipcode: String(zipcode || "").slice(0, 20),
                country: String(country || "India").slice(0, 100),
                landmark: String(landmark || "").slice(0, 200),
                lat: hasPin ? lat : null,
                lng: hasPin ? lng : null
            };
        }
        if (contact && typeof contact === "object") {
            update.checkoutContact = {
                fullName: String(contact.fullName || "").trim().slice(0, 150),
                email: String(contact.email || "").trim().slice(0, 254),
                phone: String(contact.phone || "").trim().slice(0, 20),
                altPhone: String(contact.altPhone || "").trim().slice(0, 20)
            };
        }
        if (Object.keys(update).length) await userModel.findByIdAndUpdate(req.body.userId, { $set: update });
        res.json({ success: true });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

export { getAddress, saveAddress };

// ---- multiple addresses: address1, address2... (last used first) ----
const latestFirst = (a, b) => new Date(b.lastUsedAt) - new Date(a.lastUsedAt);
const normalized = value => String(value || "").trim().toLowerCase();
const sameLocation = (a, b) => ["street", "city", "state", "zipcode", "country"]
    .every(field => normalized(a[field]) === normalized(b?.[field]));

const cleanAddr = (b) => ({
    label: String(b.label || "").slice(0, 30),
    street: String(b.street || "").slice(0, 500),
    city: String(b.city || "Lucknow").slice(0, 100),
    state: String(b.state || "Uttar Pradesh").slice(0, 100),
    zipcode: String(b.zipcode || "").slice(0, 20),
    country: String(b.country || "India").slice(0, 100),
    landmark: String(b.landmark || "").slice(0, 200),
    lat: b.lat != null ? Number(b.lat) : null,
    lng: b.lng != null ? Number(b.lng) : null,
    lastUsedAt: new Date()
});

// GET /api/user/addresses — sorted last-used first
const listAddresses = async (req, res) => {
    try {
        const user = await userModel.findById(req.body.userId).select("addresses");
        const list = [...(user?.addresses || [])].sort(latestFirst);
        res.json({ success: true, data: list });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// POST /api/user/addresses — add (max 5)
const addAddress = async (req, res) => {
    try {
        const user = await userModel.findById(req.body.userId);
        if (!user) return res.json({ success: false, message: "Error" });
        if (user.addresses.length >= 5) {
            return res.json({ success: false, message: "Max 5 addresses" });
        }
        user.addresses.push(cleanAddr(req.body));
        // also keep legacy single field in sync
        user.savedAddress = { ...cleanAddr(req.body) };
        await user.save();
        res.json({ success: true, data: user.addresses });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// PUT /api/user/addresses/:id — edit (also marks last used)
const updateAddress = async (req, res) => {
    try {
        const user = await userModel.findById(req.body.userId);
        const a = user?.addresses.id(req.params.id);
        if (!a) return res.json({ success: false, message: "Not found" });
        const next = cleanAddr({ ...a.toObject(), ...req.body });
        // Never reuse the old map pin when the street or locality has changed.
        if (!sameLocation(a, next) && (req.body.lat == null || req.body.lng == null)) {
            next.lat = null;
            next.lng = null;
        }
        Object.assign(a, next);
        user.savedAddress = next;
        await user.save();
        res.json({ success: true, data: user.addresses });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// DELETE /api/user/addresses/:id
const deleteAddress = async (req, res) => {
    try {
        const user = await userModel.findById(req.body.userId);
        const removed = user?.addresses.id(req.params.id);
        if (!removed) return res.json({ success: false, message: "Not found" });
        // Checkout can also store a one-off address outside the address book.
        // Only replace its autofill when it belongs to the deleted entry.
        const replaceDefault = sameLocation(removed, user.savedAddress);
        user.addresses.pull({ _id: req.params.id });
        if (replaceDefault) {
            const next = [...user.addresses].sort(latestFirst)[0];
            user.savedAddress = next ? cleanAddr(next) : {};
        }
        await user.save();
        res.json({ success: true, data: user.addresses });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// POST /api/user/addresses/use/:id — mark last used (switch address)
const useAddress = async (req, res) => {
    try {
        const user = await userModel.findById(req.body.userId);
        const a = user?.addresses.id(req.params.id);
        if (!a) return res.json({ success: false, message: "Not found" });
        a.lastUsedAt = new Date();
        user.savedAddress = { ...cleanAddr(a.toObject()) };
        await user.save();
        res.json({ success: true, data: a });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

export { listAddresses, addAddress, updateAddress, deleteAddress, useAddress };
