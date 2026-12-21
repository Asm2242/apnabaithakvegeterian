package com.apnabaithak.admin;
import android.app.*;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import java.io.*;
public class Main extends Activity {
 WebView web;
 public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  web=new WebView(this);
  web.addJavascriptInterface(new Vault(getSharedPreferences("access",0)),"Vault");
  setContentView(web);
  web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){public WindowInsets onApplyWindowInsets(View v,WindowInsets i){
    v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom()); return i;}
  });
  web.getSettings().setJavaScriptEnabled(true);
  web.getSettings().setAllowFileAccess(false);
  web.getSettings().setAllowContentAccess(false);
  web.setWebChromeClient(new WebChromeClient());
  web.setWebViewClient(new WebViewClient(){
    public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
  });
  try(InputStream s=getAssets().open("index.html")){
   ByteArrayOutputStream out=new ByteArrayOutputStream();
   byte[] buf=new byte[8192]; int n;
   while((n=s.read(buf))!=-1)out.write(buf,0,n);
   web.loadDataWithBaseURL("https://localhost/",out.toString("UTF-8"),"text/html","UTF-8",null);
  }catch(IOException e){finish();}
 }
 public void onBackPressed(){web.evaluateJavascript("window.backAction && backAction()",new ValueCallback<String>(){public void onReceiveValue(String v){if(!"true".equals(v))moveTaskToBack(true);}});}
 public void onPause(){web.setVisibility(View.INVISIBLE);web.evaluateJavascript("window.lockApp && lockApp()",null);super.onPause();}
 public void onResume(){super.onResume();web.setVisibility(View.VISIBLE);}
 public void onDestroy(){web.destroy();super.onDestroy();}
}
