import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { AuthContext, useAuth, type AuthContextType } from "./authContext";

test("account consumers retain the shared context when the provider is updated", () => {
    const value: AuthContextType = {
        state: "DISCONNECTED", walletAddress: null, profile: null, isAdmin: false,
    };
    const observed: AuthContextType[] = [];
    function Consumer() {
        observed.push(useAuth());
        return null;
    }
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
        tree = TestRenderer.create(<AuthContext.Provider value={value}><Consumer /></AuthContext.Provider>);
    });
    const updated: AuthContextType = { ...value, state: "AUTHENTICATED", isAdmin: true };
    act(() => {
        tree?.update(<AuthContext.Provider value={updated}><Consumer /></AuthContext.Provider>);
    });
    assert.equal(observed[0], value);
    assert.equal(observed.at(-1), updated);
    act(() => tree?.unmount());
});