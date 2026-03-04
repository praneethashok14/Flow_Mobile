use serde::Serialize;
use std::sync::Mutex;

#[derive(Debug, Serialize, Clone)]
pub struct TabInfo {
    pub id: u32,
    pub url: String,
    pub title: String,
    pub is_active: bool,
}

#[derive(Debug)]
pub struct Tab {
    pub id: u32,
    pub url: String,
    pub title: String,
}

pub struct TabManager {
    pub tabs: Vec<Tab>,
    pub active_id: Option<u32>,
    next_id: u32,
}

impl TabManager {
    pub fn new() -> Self {
        Self { tabs: vec![], active_id: None, next_id: 1 }
    }

    pub fn add_tab(&mut self, url: &str) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        self.tabs.push(Tab { id, url: url.to_string(), title: url.to_string() });
        self.active_id = Some(id);
        id
    }

    pub fn remove_tab(&mut self, id: u32) {
        if let Some(pos) = self.tabs.iter().position(|t| t.id == id) {
            self.tabs.remove(pos);
            if self.active_id == Some(id) {
                self.active_id = if pos < self.tabs.len() {
                    Some(self.tabs[pos].id)
                } else if pos > 0 {
                    Some(self.tabs[pos - 1].id)
                } else {
                    None
                };
            }
        }
    }

    pub fn set_active(&mut self, id: u32) {
        if self.tabs.iter().any(|t| t.id == id) {
            self.active_id = Some(id);
        }
    }

    pub fn get_tab(&self, id: u32) -> Option<&Tab> {
        self.tabs.iter().find(|t| t.id == id)
    }

    pub fn get_tab_mut(&mut self, id: u32) -> Option<&mut Tab> {
        self.tabs.iter_mut().find(|t| t.id == id)
    }

    pub fn active_tab_url(&self) -> Option<String> {
        self.active_id.and_then(|id| self.get_tab(id)).map(|t| t.url.clone())
    }

    pub fn all_infos(&self) -> Vec<TabInfo> {
        self.tabs
            .iter()
            .map(|t| TabInfo {
                id: t.id,
                url: t.url.clone(),
                title: t.title.clone(),
                is_active: self.active_id == Some(t.id),
            })
            .collect()
    }
}

impl Default for TabManager {
    fn default() -> Self {
        Self::new()
    }
}

pub type TabState = Mutex<TabManager>;
