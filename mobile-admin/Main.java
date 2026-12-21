package com.apnabaithak.admin;
import android.app.*;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import java.io.*;
public class Main extends Activity {
 WebView web;
 public class Alerts {
  @JavascriptInterface public void maps(double lat,double lng){
   if(!(Math.abs(lat)<=90&&Math.abs(lng)<=180))return;
   try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://www.google.com/maps/dir/?api=1&destination="+lat+","+lng)));}catch(Exception ignored){}
  }
  @JavascriptInterface public boolean enabled(){return Watch.current!=null;}
  @JavascriptInterface public String incoming(){return Watch.incoming;}
  @JavascriptInterface public void mute(){runOnUiThread(new Runnable(){public void run(){if(Watch.current!=null)Watch.current.mute();}});}
  @JavascriptInterface public void stop(){stopService(new android.content.Intent(Main.this,Watch.class));}
  @JavascriptInterface public void enable(final String t){
   runOnUiThread(new Runnable(){public void run(){
    if(!hasWindowFocus())return;
    if(android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
     requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},7);return;
    }
    if(!getSystemService(NotificationManager.class).areNotificationsEnabled()){
     startActivity(new android.content.Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE",getPackageName()));return;
    }
    getSystemService(NotificationManager.class).cancel(33);
    startForegroundService(new android.content.Intent(Main.this,Watch.class).putExtra("session",t));
   }});
  }
 }
 public void onNewIntent(android.content.Intent i){super.onNewIntent(i);if("orders".equals(i.getAction())){
  if(Watch.current!=null)Watch.current.mute();
  web.evaluateJavascript("if(window.switchTab && document.querySelector('#body')){switchTab(0);refresh()}",null);
 }}
 public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  web=new WebView(this);
  web.addJavascriptInterface(new Alerts(),"Alerts");
  web.addJavascriptInterface(new Vault(getSharedPreferences("access",0)),"Vault");
  setContentView(web);
  web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){public WindowInsets onApplyWindowInsets(View v,WindowInsets i){
    v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom()); return i;}
  });
  web.getSettings().setJavaScriptEnabled(true);
  web.getSettings().setUserAgentString(web.getSettings().getUserAgentString()+" BaithakAdmin/1.2 (apnabaithak.com)");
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
