export const CLASS_LABELS = { physical:'Vật lý', special:'Đặc biệt', status:'Hỗ trợ' }
export const EFFECT_LABELS = { damage:'Gây sát thương',buff:'Tăng chỉ số',debuff:'Giảm chỉ số',status:'Gây trạng thái',heal:'Hồi phục',protect:'Bảo vệ',field:'Thay đổi sân' }
export function presentationFor(id, canonicalInfo={}, catalogue={}) {
 const p=catalogue[id]??{}
 return {
  id, type:canonicalInfo.type??p.type??null,
  class:canonicalInfo.damageClass??p.class??null,
  power:canonicalInfo.power!==undefined?canonicalInfo.power:p.power??null,
  accuracy:canonicalInfo.accuracy!==undefined?canonicalInfo.accuracy:p.accuracy??null,
  pp:canonicalInfo.pp??p.pp??null,
  effects:p.effects??[],descriptionVi:p.descriptionVi??'Chưa có mô tả tiếng Việt cho chiêu này.',
  disclaimer:p.implemented===false?'Hiệu ứng chưa được hỗ trợ đầy đủ trong đối kháng.':p.implemented==null?'Chưa xác nhận mức hỗ trợ trong đối kháng.':null,
 }
}
