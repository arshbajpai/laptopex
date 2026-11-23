import mongoose from 'mongoose';
import ContactLead from '@/models/ContactLead';
import CrmLead from '@/models/CrmLead';
import { assignNextFormLead } from '@/utils/formSubmissionDistribution';
import { createCrmLeadEntry } from '@/utils/crmLead';
import crypto from 'node:crypto';
export async function deliverAdminLead({id,payload:p}) {
  const contactId = new mongoose.Types.ObjectId(crypto.createHash('sha256').update('form:'+id).digest('hex').slice(0,24));
  let contact = await ContactLead.findById(contactId).lean();
  if(!contact){
    let assignment={};
    try{assignment=await assignNextFormLead({rfid:p.rfid,pageUrl:p.page_url,timestamp:p.submitted_at,source:p.source,location:p.location,metadata:{submission_id:id}})}catch{}
    contact=await ContactLead.findOneAndUpdate({_id:contactId},{$setOnInsert:{name:p.name,email:p.email,phone:p.phone,message:p.message,source:p.source,rfid:p.rfid,pageUrl:p.page_url,assignedUserId:mongoose.Types.ObjectId.isValid(assignment.assignedUserId)?assignment.assignedUserId:null,assignedUserName:assignment.assignedUserName||'',assignedUserEmail:assignment.assignedUserEmail||'',assignedUserPhone:assignment.assignedUserPhone||'',distributionFallback:!!assignment.fallback,assignedAtClientTimestamp:new Date(p.submitted_at),metadata:{submission_id:id,attribution:p.admin_attribution,visitorLocation:p.location,visitorSessionId:p.session_id,customFields:p.customFields,leadType:p.leadType,lookingFor:p.lookingFor,productTitle:p.productTitle,productSlug:p.productSlug}}},{upsert:true,new:true,setDefaultsOnInsert:true}).lean();
  }
  const sourceRefId=String(contactId);
  if(!await CrmLead.exists({source:'form',sourceRefId}))await createCrmLeadEntry({source:'form',sourceRefId,rfid:p.rfid,gclid:p.admin_attribution?.gclid,sessionId:p.session_id,name:p.name,mobile:p.phone,email:p.email,pageUrl:p.page_url,location:p.location,attribution:p.admin_attribution,assignedUserId:contact.assignedUserId,assignedUserName:contact.assignedUserName,assignedUserPhone:contact.assignedUserPhone,requirement:p.message||p.lookingFor||p.leadType,metadata:{submission_id:id,contactLeadId:sourceRefId,source:p.source,customFields:p.customFields,productTitle:p.productTitle,productSlug:p.productSlug},consent:p.advertising_consent});
}
