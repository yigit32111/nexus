import test from "node:test";
import assert from "node:assert/strict";
import {normalizeInterfaceLanguage,interfaceText} from "../lib/core/interface-language.ts";
test("only Turkish and English interface preferences are accepted",()=>{assert.equal(normalizeInterfaceLanguage("en"),"en");for(const value of ["tr","de",null,undefined,{},true])assert.equal(normalizeInterfaceLanguage(value),"tr");});
test("explicit translations preserve Turkish defaults and unknown text",()=>{for(const [tr,en] of [["Ayarlar","Settings"],["Giriş yap","Sign in"],["Yeni sohbet","New chat"],["Gönder","Send"],["Model seç","Select model"],["Arayüz dili","Interface language"]]){assert.equal(interfaceText("tr",tr),tr);assert.equal(interfaceText("en",tr),en);}assert.equal(interfaceText("en","unknown user content"),"unknown user content");assert.equal(interfaceText("en","constructor"),"constructor");});
