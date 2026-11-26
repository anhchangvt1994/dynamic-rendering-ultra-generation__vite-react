import { presentationFor } from './movePresentation.mjs'
const normalize = text => String(text??'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').toLowerCase().replace(/[-_\s]+/g,'')
export const pickerContextKey=(pokemonId,slot)=>`${pokemonId}:${slot}`
export function filterPickerRows(rows,{query='',method='all',damageClass='all',effects=[]}={},catalogue={}) {
 return rows.filter(row=>{
  const p=presentationFor(row.move,row,catalogue)
  return (method==='all'||row.method===method) && (damageClass==='all'||p.class===damageClass) && (!effects.length||effects.some(e=>p.effects.includes(e))) && (!query||normalize(row.move).includes(normalize(query)))
 })
}
export function pickerSelection({slot,candidate,mode='replace',rows,build,busy}) {
 const no=reason=>({canConfirm:false,reason})
 if(busy)return no('Đang lưu…')
 if(mode==='clear')return build.moves[slot]?{canConfirm:true,reason:null}:no('Ô chiêu đang trống.')
 if(!candidate)return no('Chọn một chiêu để so sánh.')
 if(candidate===build.moves[slot])return no('Chiêu này đang được dùng ở ô hiện tại.')
 if(build.moves.some((m,i)=>i!==slot&&m===candidate))return no('Chiêu này đang ở ô khác.')
 const row=rows.find(r=>r.move===candidate)
 if(!row)return no('Chiêu không còn trong danh sách có thể học.')
 if(row.reason)return no(row.reason)
 return {canConfirm:true,reason:null}
}
