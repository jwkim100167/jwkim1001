import { supabase } from '../../supabaseClient';

// 만다라트는 사용자당 연도별 1행 (user_id, year)

export async function loadMandalartFromDB(userId, year) {
  const { data, error } = await supabase
    .from('mandalartTable')
    .select('cells')
    .eq('user_id', userId)
    .eq('year', year)
    .maybeSingle();

  if (error) {
    console.error('만다라트 로드 실패:', error);
    return null;
  }
  return data?.cells ?? null;
}

export async function loadMandalartSettings(userId, year) {
  const { data, error } = await supabase
    .from('mandalartTable')
    .select('settings')
    .eq('user_id', userId)
    .eq('year', year)
    .maybeSingle();

  if (error) {
    console.error('만다라트 설정 로드 실패:', error);
    return null;
  }
  return data?.settings ?? null;
}

// 행이 없는 사용자도 있으므로 현재 cells 와 함께 upsert
export async function saveMandalartSettings(userId, year, settings, cells) {
  const { error } = await supabase
    .from('mandalartTable')
    .upsert(
      { user_id: userId, year, settings, cells },
      { onConflict: 'user_id,year' }
    );

  if (error) {
    console.error('만다라트 설정 저장 실패:', error);
    return false;
  }
  return true;
}

export async function saveMandalartToDB(userId, year, cells) {
  const { error } = await supabase
    .from('mandalartTable')
    .upsert(
      { user_id: userId, year, cells, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,year' }
    );

  if (error) {
    console.error('만다라트 저장 실패:', error);
    return false;
  }
  return true;
}

// 내가 만다라트를 가진 연도 목록 (오름차순)
export async function listMandalartYears(userId) {
  const { data, error } = await supabase
    .from('mandalartTable')
    .select('year')
    .eq('user_id', userId)
    .order('year');

  if (error) {
    console.error('만다라트 연도 조회 실패:', error);
    return [];
  }
  return (data || []).map(r => r.year);
}
