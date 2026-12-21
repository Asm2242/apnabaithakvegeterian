package com.apnabaithak.admin;
import android.content.SharedPreferences;
import android.security.keystore.*;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import static java.nio.charset.StandardCharsets.UTF_8;

public final class Vault {
 private static final String NAME="baithak-admin-v1";
 private final SharedPreferences prefs;
 Vault(SharedPreferences p){prefs=p;}
 private KeyStore store() throws Exception {
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
  ks.load(null);
  return ks;
 }
 @JavascriptInterface public synchronized boolean ready(){return prefs.contains("session");}
 @JavascriptInterface public synchronized void reset(){
  prefs.edit().clear().commit();
  try{store().deleteEntry(NAME);}catch(Exception ignored){}
 }
 @JavascriptInterface public synchronized boolean save(String pin,String token){
  if(ready() || !pin.matches("[0-9]{4}") || token.length()<12)return false;
  try{
   KeyGenerator generator=KeyGenerator.getInstance("AES","AndroidKeyStore");
   generator.init(new KeyGenParameterSpec.Builder(NAME,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
     .setBlockModes("GCM").setEncryptionPaddings("NoPadding").setKeySize(256).build());
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.ENCRYPT_MODE,generator.generateKey());
   c.updateAAD(pin.getBytes(UTF_8));
   return prefs.edit().putString("iv",Base64.encodeToString(c.getIV(),2))
    .putString("session",Base64.encodeToString(c.doFinal(token.getBytes(UTF_8)),2)).putInt("tries",0).commit();
  }catch(Exception ex){reset();return false;}
 }
 @JavascriptInterface public synchronized String unlock(String pin){
  if(!ready() || !pin.matches("[0-9]{4}"))return "";
  int tries=prefs.getInt("tries",0)+1;
  if(tries>5 || !prefs.edit().putInt("tries",tries).commit()){reset();return "";}
  try{
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.DECRYPT_MODE,store().getKey(NAME,null),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),2)));
   c.updateAAD(pin.getBytes(UTF_8));
   String result=new String(c.doFinal(Base64.decode(prefs.getString("session",""),2)),UTF_8);
   prefs.edit().putInt("tries",0).commit();
   return result;
  }catch(Exception ex){if(tries>=5)reset();return "";}
 }
}
