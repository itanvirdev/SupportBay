import { MenuFoldOutlined } from '@ant-design/icons';
import { Button, Drawer, Grid, Menu, type MenuProps } from 'antd';
import { useEffect, useState } from 'react';
import { NotificationTemplateWorkspace } from './NotificationTemplateWorkspace';
import { EnvatoLoginWorkspace } from './EnvatoLoginWorkspace';
import { LemonSqueezyWorkspace } from './LemonSqueezyWorkspace';
import { SavedReplyWorkspace } from './SavedReplyWorkspace';
import { CategoryWorkspace } from './CategoryWorkspace';
import { TagWorkspace } from './TagWorkspace';
import { CustomFieldWorkspace } from './CustomFieldWorkspace';
import { RoleWorkspace } from './RoleWorkspace';
import { GeneralWorkspace } from './GeneralWorkspace';
import { getAdminConfig } from './config';
import { SecurityWorkspace } from './SecurityWorkspace';
import { WeekendHolidayWorkspace } from './WeekendHolidayWorkspace';
import { AutoCloseWorkspace } from './AutoCloseWorkspace';
import { AssignRuleWorkspace } from './AssignRuleWorkspace';

type SettingsSection = 'general'|'security'|'roles'|'categories'|'tags'|'custom-fields'|'assign-rules'|'saved-replies'|'notifications'|'weekend'|'auto-close'|'envato'|'lemonsqueezy';
const sections:SettingsSection[]=['general','security','roles','categories','tags','custom-fields','assign-rules','saved-replies','notifications','weekend','auto-close'];

function route(){
  const params=new URLSearchParams(window.location.search);
  if(params.get('settings')==='integrations'&&params.get('integration')==='envato')return {section:'envato' as const,tab:params.get('tab')==='login-with-envato'?'oauth' as const:'main' as const};
  if(params.get('settings')==='integrations'&&params.get('integration')==='lemonsqueezy')return {section:'lemonsqueezy' as const,tab:'main' as const};
  const requested=params.get('settings') as SettingsSection|null;
  return {section:requested&&sections.includes(requested)?requested:'general' as SettingsSection,tab:'main' as const};
}

export function SettingsWorkspace(){
  const config=getAdminConfig();
  const initial=route();
  const [section,setSection]=useState<SettingsSection>(initial.section);
  const [envatoTab,setEnvatoTab]=useState<'main'|'oauth'>(initial.tab);
  const [integrationsOpen,setIntegrationsOpen]=useState(initial.section==='envato');
  // Below the large breakpoint the section menu moves into a drawer, like the live site.
  const menuInDrawer=Grid.useBreakpoint().lg===false;
  const [menuOpen,setMenuOpen]=useState(false);
  const navigate=(next:SettingsSection,tab: 'main'|'oauth'=envatoTab,replace=false)=>{
    const url=new URL(window.location.href);
    if(next==='envato'||next==='lemonsqueezy'){url.searchParams.set('settings','integrations');url.searchParams.set('integration',next);if(next==='envato')url.searchParams.set('tab',tab==='oauth'?'login-with-envato':'main');else url.searchParams.delete('tab');}
    else{url.searchParams.set('settings',next);url.searchParams.delete('integration');if(next==='weekend')url.searchParams.set('tab','weekend');else url.searchParams.delete('tab');}
    window.history[replace?'replaceState':'pushState']({},'',url);setSection(next);setEnvatoTab(tab);if(next==='envato'||next==='lemonsqueezy')setIntegrationsOpen(true);
  };
  useEffect(()=>{const pop=()=>{const next=route();setSection(next.section);setEnvatoTab(next.tab);setIntegrationsOpen(next.section==='envato'||next.section==='lemonsqueezy');};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[]);
  useEffect(()=>{if(!new URLSearchParams(window.location.search).has('settings'))navigate(section,envatoTab,true);},[]);
  const items:MenuProps['items']=[
    {key:'general',label:'General'},
    {key:'security',label:'Security'},
    ...(config.canManageRoles?[{key:'roles',label:'User Roles'}]:[]),
    ...(config.canManageCategories?[{key:'categories',label:'Categories'}]:[]),
    ...(config.canManageTags?[{key:'tags',label:'Tags'}]:[]),
    {key:'assign-rules',label:'Assign Rules'},
    {key:'notifications',label:'Email Notifications'},
    ...(config.canManageSavedReplies?[{key:'saved-replies',label:'Saved Replies'}]:[]),
    ...(config.canManageCustomFields?[{key:'custom-fields',label:'Custom Fields'}]:[]),
    {key:'weekend',label:'Weekend & Holiday'},
    {key:'auto-close',label:'Auto Close & Delete'},
    {key:'integrations',label:'Integrations',children:[{key:'envato',label:'Envato'},{key:'lemonsqueezy',label:'Lemon Squeezy'}]},
  ];
  const sectionMenu=<Menu mode="inline" items={items} selectedKeys={[section]} openKeys={integrationsOpen?['integrations']:[]} onOpenChange={keys=>setIntegrationsOpen(keys.includes('integrations'))} onClick={({key})=>{navigate(key as SettingsSection);setMenuOpen(false);}}/>;
  return <section className="sbay-settings" aria-label="Settings">
    {menuInDrawer?null:<nav className="sbay-settings__menu" aria-label="Settings sections">{sectionMenu}</nav>}
    {menuInDrawer?<Drawer title="Settings" placement="right" size={320} open={menuOpen} onClose={()=>setMenuOpen(false)} closable={{placement:'start'}} destroyOnHidden rootClassName="sbay-settings-drawer">{sectionMenu}</Drawer>:null}
    <div className="sbay-settings__content">
      {menuInDrawer?<div className="sbay-settings__toggle"><Button icon={<MenuFoldOutlined/>} aria-label="Settings sections" onClick={()=>setMenuOpen(true)}>Sections</Button></div>:null}{section==='general'?<GeneralWorkspace/>:section==='security'?<SecurityWorkspace/>:section==='roles'?<RoleWorkspace/>:section==='categories'?<CategoryWorkspace/>:section==='tags'?<TagWorkspace/>:section==='custom-fields'?<CustomFieldWorkspace/>:section==='assign-rules'?<AssignRuleWorkspace/>:section==='saved-replies'?<SavedReplyWorkspace/>:section==='notifications'?<NotificationTemplateWorkspace/>:section==='weekend'?<WeekendHolidayWorkspace/>:section==='auto-close'?<AutoCloseWorkspace/>:section==='lemonsqueezy'?<LemonSqueezyWorkspace/>:<EnvatoLoginWorkspace tab={envatoTab} onTabChange={tab=>navigate('envato',tab)}/>}</div>
  </section>;
}
