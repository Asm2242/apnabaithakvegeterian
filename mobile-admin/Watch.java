package com.apnabaithak.admin;
import android.app.*;
import android.os.*;
import android.content.*;
import android.media.*;
import java.util.*;
import java.io.*;
import java.net.*;
import org.json.*;

public class Watch extends Service {
 static volatile Watch current;
 static volatile String incoming="";
 NotificationManager nm;
 Handler main=new Handler(Looper.getMainLooper());
 volatile String token;
 String previous="";
 Set<String> ids=new HashSet<String>();
 public IBinder onBind(Intent i){return null;}
 public void onCreate(){
  super.onCreate();
  nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("desk","Order monitor",2));
  NotificationChannel c=new NotificationChannel("orders1","New orders",4);
  c.enableVibration(true);
  c.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
  nm.createNotificationChannel(c);
 }
 PendingIntent action(String name){
  return PendingIntent.getService(this,0,new Intent(this,Watch.class).setAction(name),PendingIntent.FLAG_IMMUTABLE);
 }
 Notification card(String title,String text,boolean ring){
  PendingIntent open=PendingIntent.getActivity(this,1,new Intent(this,Main.class).setAction("orders").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE);
  Notification.Builder b=new Notification.Builder(this,ring?"orders1":"desk")
   .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(text)
   .setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(open)
   .setVisibility(Notification.VISIBILITY_PRIVATE).setOngoing(!ring).setOnlyAlertOnce(!ring)
   .addAction(0,ring?"Open order":"Manage orders",open)
   .addAction(0,ring?"Silence":"Stop alerts",action(ring?"mute":"stop"));
  Notification n=b.build();
  if(ring)n.flags|=Notification.FLAG_INSISTENT;
  return n;
 }
 void status(String text){
  if(!text.equals(previous)){nm.notify(31,card("Baithak • On duty",text,false));previous=text;}
 }
 void mute(){incoming="";nm.cancel(32);}
 public int onStartCommand(Intent intent,int flags,int startId){
  String a=intent==null?"":intent.getAction();
  if("stop".equals(a)){stopSelf();return START_NOT_STICKY;}
  if("mute".equals(a)){mute();if(token==null)stopSelf();return START_NOT_STICKY;}
  final String t=intent.getStringExtra("session");
  if(t==null){stopSelf();return START_NOT_STICKY;}
  if(t.equals(token))return START_NOT_STICKY;
  token=t;current=this;previous="";ids.clear();
  startForeground(31,card("Baithak • On duty","Checking new orders…",false));
  new Thread(new Runnable(){public void run(){poll(t);}}).start();
  return START_NOT_STICKY;
 }
 void poll(final String t){
  while(token==t){
   HttpURLConnection c=null;
   try{
    c=(HttpURLConnection)new URL("https://apnabaithak.onrender.com/api/order/alerts?desk=1&dispatch=1").openConnection();
    c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setRequestProperty("token",t);
    c.setConnectTimeout(10000);c.setReadTimeout(10000);
    StringBuilder body=new StringBuilder();
    try(BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){
     String line;while((line=in.readLine())!=null)body.append(line);
    }
    final JSONObject result=new JSONObject(body.toString());
    main.post(new Runnable(){public void run(){
     if(token!=t)return;
     JSONArray rows=result.optJSONArray("data");
     if(rows!=null && result.optBoolean("success")){display(rows,result.optJSONArray("issues"));support(result);}
     else if(result.optString("message").toLowerCase(Locale.ROOT).matches(".*(expired|invalid|denied|disabled|authorized|jwt).*")){
      mute();nm.notify(33,card("Sign in again","Order monitoring stopped",false));stopSelf();
     }else status("Unable to refresh • Retrying");
    }});
   }catch(Exception e){main.post(new Runnable(){public void run(){if(token==t)status("Connection interrupted • Retrying");}});}
   finally{if(c!=null)c.disconnect();}
   try{Thread.sleep(12000);}catch(InterruptedException e){return;}
  }
 }
 Set<String> supportIds=new HashSet<String>();
 void support(JSONObject result){
  Set<String> next=new HashSet<String>();int messages=0;
  for(String key:new String[]{"messages","requests"}){
   JSONArray list=result.optJSONArray(key);
   if(list==null)continue;
   if("messages".equals(key))messages=list.length();
   for(int i=0;i<list.length();i++)next.add(key+list.optString(i));
  }
  if(next.isEmpty())nm.cancel(34);
  else if(!next.equals(supportIds)){
   NotificationChannel channel=new NotificationChannel("support","Customer requests and chat",4);
   channel.enableVibration(true);nm.createNotificationChannel(channel);
   PendingIntent open=PendingIntent.getActivity(this,34,new Intent(this,Main.class).setAction("support").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE);
   nm.notify(34,new Notification.Builder(this,"support").setSmallIcon(android.R.drawable.ic_dialog_email)
    .setContentTitle("Baithak • Customer support").setContentText(messages+" unread messages • "+(next.size()-messages)+" pending requests")
    .setVisibility(Notification.VISIBILITY_PRIVATE).setOnlyAlertOnce(supportIds.containsAll(next)).setAutoCancel(true).setContentIntent(open).build());
  }
  supportIds=next;
 }
 void display(JSONArray rows,JSONArray issues){
  Set<String> next=new HashSet<String>();String fresh="",detail="";
  if(issues!=null)for(int i=0;i<issues.length();i++){
   JSONObject issue=issues.optJSONObject(i);if(issue==null)continue;
   String id=issue.optString("_id");if(id.length()<6)continue;
   String key=id+":"+issue.optString("riderIssueAt");
   next.add(key);
   String line="Rider • #"+id.substring(id.length()-6)+" • "+issue.optString("riderIssue");
   if(i<3)detail+="\n"+line;
   if(fresh.isEmpty()&&!ids.contains(key))fresh=line;
  }
  for(int i=0;i<rows.length();i++){
   JSONObject o=rows.optJSONObject(i);if(o==null)continue;
   String id=o.optString("_id");if(id.length()<6)continue;
   next.add(id);
   String line="#"+id.substring(id.length()-6)+" • ₹"+o.optString("amount")+" • "+("takeaway".equals(o.optString("mode"))?"Pickup":"Delivery");
   if(i<3)detail+="\n"+line;
   if(fresh.isEmpty()&&!ids.contains(id))fresh=line;
  }
  ids=next;
  status(next.isEmpty()?"Waiting for new orders":next.size()+" needing attention"+detail);
  if(next.isEmpty())mute();
  else if(!fresh.isEmpty()){
   mute();incoming=fresh;
   nm.notify(32,card(fresh.startsWith("Rider")?"Rider needs help":"New order • Apna Baithak",fresh,true));
  }
 }
 public void onDestroy(){token=null;current=null;nm.cancel(34);mute();main.removeCallbacksAndMessages(null);stopForeground(true);super.onDestroy();}
}
