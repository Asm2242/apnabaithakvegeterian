import test from "node:test";
import assert from "node:assert/strict";
import userModel from "../models/userModel.js";
import { deleteAddress, getAddress, updateAddress } from "../controllers/userController.js";

const one = { street: "1 Test Street", zipcode: "226013", lat: 26.9, lng: 80.9 };
const two = { street: "2 Test Street", zipcode: "226013", lat: 27, lng: 81 };

function fixture(t, addresses, savedAddress = one) {
    const user = new userModel({ addresses, savedAddress });
    t.mock.method(user, "save", async () => user);
    t.mock.method(userModel, "findById", () => ({
        select: () => user,
        then: resolve => resolve(user)
    }));
    return async (handler, fields = {}) => {
        const req = { body: { userId: user.id, ...fields }, params: { id: user.addresses[0]?.id } };
        let body;
        await handler(req, { json: value => { body = value; } });
        assert.equal(body.success, true);
        return body;
    };
}

test("deleting the only address clears checkout autofill, including the pin", async t => {
    const call = fixture(t, [one]);
    await call(deleteAddress);
    const checkout = await call(getAddress);
    assert.equal(checkout.addresses.length, 0);
    assert.ok(!checkout.address.street && checkout.address.lat == null && checkout.address.lng == null);
});

test("deleting the default address selects the most recently used remaining entry", async t => {
    const call = fixture(t, [one, { street: "Older", lastUsedAt: new Date(0) }, two]);
    await call(deleteAddress);
    const { address } = await call(getAddress);
    assert.equal(address.street, two.street);
    assert.equal(address.lat, two.lat);
});

test("a different checkout address remains stored", async t => {
    const call = fixture(t, [one], two);
    await call(deleteAddress);
    assert.equal((await call(getAddress)).address.street, two.street);
});

test("editing a street discards its old pin but a label change retains it", async t => {
    const call = fixture(t, [one]);
    await call(updateAddress, { label: "Home" });
    assert.equal((await call(getAddress)).address.lat, one.lat);
    await call(updateAddress, { street: two.street });
    const { address, addresses } = await call(getAddress);
    assert.equal(address.street, two.street);
    assert.equal(address.lat, null);
    assert.equal(addresses[0].lng, null);
});
