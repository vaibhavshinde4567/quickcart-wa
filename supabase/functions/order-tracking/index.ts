import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const hex=(b:Uint8Array)=>[...b].map(x=>x.toString(16).padStart(2,"0")).join("");
const digest=async(v:string)=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))));
const randomHex=(n:number)=>{const b=new Uint8Array(n);crypto.getRandomValues(b);return hex(b);};
const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const publicClient=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
async function signedInOwner(req:Request){const header=req.headers.get("Authorization")||"";if(!header.startsWith("Bearer "))return null;const {data,error}=await publicClient.auth.getUser(header.slice(7));return error?null:data.user;}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const body=await req.json();
  if(body.action==="publicRating"){
   const shopId=body.shopId;
   if(typeof shopId!=="string"||!/^[0-9a-f-]{36}$/i.test(shopId))return reply({error:"Invalid shop."},400);
   const {data,error}=await admin.rpc("get_public_shop_rating_summary",{p_shop_id:shopId});
   if(error)return reply({error:"Rating summary is temporarily unavailable."},503);
   const summary=data?.[0];
   return reply({averageRating:Number(summary?.average_rating||0),reviewCount:Number(summary?.review_count||0)});
  }
  if(body.action==="create"){
   const {shopId,customer,items,totalPaise,deliveryLatitude,deliveryLongitude}=body;
   if(typeof shopId!=="string"||!/^[0-9a-f-]{36}$/i.test(shopId))return reply({error:"Invalid shop."},400);
   if(!customer||typeof customer.name!=="string"||customer.name.trim().length<1||customer.name.trim().length>80)return reply({error:"Enter a valid customer name."},400);
   if(typeof customer.address!=="string"||customer.address.length>200||typeof customer.instructions!=="string"||customer.instructions.length>160)return reply({error:"Check the delivery details."},400);
   if(!Array.isArray(items)||items.length<1||items.length>100||!Number.isSafeInteger(totalPaise)||totalPaise<=0)return reply({error:"Invalid order details."},400);
   const token=randomHex(32);const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0");
   if(typeof deliveryLatitude!=="number"||typeof deliveryLongitude!=="number"||deliveryLatitude < -90||deliveryLatitude > 90||deliveryLongitude < -180||deliveryLongitude > 180)return reply({error:"Pin your delivery location on the map."},400);
   const {data,error}=await admin.rpc("create_order_with_tracking_and_location",{p_shop_id:shopId,p_customer_name:customer.name.trim(),p_delivery_address:customer.address||null,p_instructions:customer.instructions||null,p_items:items,p_total_paise:totalPaise,p_tracking_token_hash:await digest(token),p_delivery_code:code,p_delivery_latitude:deliveryLatitude,p_delivery_longitude:deliveryLongitude});
   if(error){
    const message=String(error.message||"");
    if(/insufficient stock|available stock|reserved quantity/i.test(message))return reply({error:"One or more products no longer have enough stock. Refresh the store and try again."},409);
    if(/product details changed|no longer available/i.test(message))return reply({error:"A product was updated or removed. Refresh the store and try again."},409);
    return reply({error:"We couldn't save this order. Please try again."},400);
   }
   return reply({orderId:data,trackingToken:token});
  }
  if(body.action==="track"){
   const token=body.token;if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))return reply({error:"Tracking link is invalid."},400);
   const {data,error}=await admin.rpc("get_order_tracking",{p_tracking_token_hash:await digest(token)});
   const order=data?.[0];if(error||!order)return reply({error:"We couldn't find this order. Check the tracking link."},404);
   const {data:feedback}=await admin.from("order_feedback").select("id").eq("order_id",order.order_id).maybeSingle();
   const {data:complaint}=await admin.from("order_complaints").select("id,status,message,seller_response,created_at,updated_at").eq("order_id",order.order_id).maybeSingle();
   return reply({orderId:order.order_id,shopName:order.shop_name,customerName:order.customer_name,items:order.items,totalPaise:order.total_paise,status:order.status,createdAt:order.created_at,updatedAt:order.updated_at,deliveryCode:order.delivery_code,feedbackSubmitted:Boolean(feedback),complaint:complaint||null});
  }
  if(body.action==="assign"){
   const user=await signedInOwner(req);if(!user)return reply({error:"Sign in as the shop owner to assign delivery."},401);
   const {orderId,name,phone}=body;if(typeof orderId!=="string"||typeof name!=="string"||typeof phone!=="string"||name.trim().length<2||name.trim().length>60||!/^[0-9]{10}$/.test(phone))return reply({error:"Enter a delivery name and 10-digit mobile number."},400);
   const token=randomHex(32);const {error}=await admin.rpc("create_delivery_assignment",{p_order_id:orderId,p_owner_id:user.id,p_token_hash:await digest(token),p_name:name.trim(),p_phone:phone});
   if(error)return reply({error:"This order is not ready for assignment, or the details are invalid."},400);
   return reply({deliveryUrl:"/?delivery="+token});
  }
  if(body.action==="task"){
   const token=body.token;if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))return reply({error:"Delivery link is invalid."},400);
   const {data,error}=await admin.rpc("get_delivery_task_with_location",{p_token_hash:await digest(token)});const task=data?.[0];
   if(error||!task)return reply({error:"Delivery task not found."},404);
   return reply({orderId:task.order_id,deliveryName:task.delivery_name,customerName:task.customer_name,deliveryAddress:task.delivery_address,instructions:task.instructions,items:task.items,totalPaise:task.total_paise,status:task.status,shopName:task.shop_name,shopWhatsapp:task.shop_whatsapp,deliveryLatitude:task.delivery_latitude,deliveryLongitude:task.delivery_longitude});
  }
  if(body.action==="pickup"||body.action==="verify"){
   const token=body.token;if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))return reply({error:"Delivery link is invalid."},400);
   if(body.action==="pickup"){
    const {data,error}=await admin.rpc("mark_delivery_picked_up",{p_token_hash:await digest(token)});
    if(error||!data)return reply({error:"This order is not ready to be picked up."},400);
    return reply({ok:true,status:"out_for_delivery"});
   }
   if(typeof body.code!=="string"||!/^[0-9]{6}$/.test(body.code))return reply({error:"Enter the six-digit customer code."},400);
   const {data,error}=await admin.rpc("verify_delivery_code",{p_token_hash:await digest(token),p_code:body.code});
   if(error)return reply({error:"Could not verify the delivery code."},500);
   if(data==="incorrect")return reply({error:"That code is incorrect. Try again."},400);
   if(data==="locked")return reply({error:"Too many incorrect attempts. Try again in 15 minutes."},429);
   if(data==="wrong_status")return reply({error:"This order is not currently out for delivery."},400);
   if(data!=="completed")return reply({error:"Delivery task not found."},404);
   return reply({ok:true,status:"completed"});
  }
  if(body.action==="complaint"){
   const token=body.token;if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))return reply({error:"Tracking link is invalid."},400);
   if(typeof body.message!=="string"||body.message.trim().length<5||body.message.length>1500)return reply({error:"Describe the issue in at least 5 characters (maximum 1,500)."},400);
   const {data,error}=await admin.rpc("create_order_complaint",{p_tracking_token_hash:await digest(token),p_message:body.message});
   if(error)return reply({error:error.message.includes("complaint_already_exists")?"A complaint has already been submitted for this order.":"Could not submit the complaint. Check your tracking link and try again."},400);
   const complaint=data?.[0];return reply({ok:true,complaintId:complaint?.complaint_id,status:complaint?.complaint_status});
  }
  if(body.action==="feedback"){
   const token=body.token;if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))return reply({error:"Tracking link is invalid."},400);
   if(!Number.isInteger(body.rating)||body.rating<1||body.rating>5||typeof body.comment!=="string"||body.comment.length>1000)return reply({error:"Check your rating and comment."},400);
   const {data,error}=await admin.rpc("submit_order_feedback",{p_tracking_token_hash:await digest(token),p_rating:body.rating,p_comment:body.comment});
   if(error)return reply({error:error.message.includes("already")?"Feedback has already been submitted.":"Feedback is available after delivery only."},400);
   return reply({ok:true});
  }
  return reply({error:"Unknown action."},400);
 }catch{return reply({error:"Something went wrong. Please try again."},500);}
});