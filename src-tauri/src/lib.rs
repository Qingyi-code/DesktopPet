mod click_through;
mod layout;
mod lifecycle;
mod llm;
mod llm_key;
mod log_dir;
mod notify;
mod plugin_admin;
mod plugin_files;
mod plugin_store;
mod plugins;
mod settings;
mod theme_file;
mod wallpaper;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        // 单实例必须是第一个插件：晚于其他插件注册时，第二个实例的窗口已经建出来了
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            // 第二次启动 = 用户想看到面板。只 focus 一个隐藏窗口等于什么都没发生
            lifecycle::show_panel(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            click_through::set_pet_click_through,
            layout::load_layout,
            layout::backup_layout,
            layout::save_layout,
            plugins::list_plugins,
            plugins::read_plugin_source,
            plugin_admin::plugin_install,
            plugin_admin::plugin_uninstall,
            lifecycle::close_panel,
            lifecycle::open_settings,
            notify::plugin_notify,
            plugin_files::plugin_files_pick,
            plugin_files::plugin_files_save,
            plugin_files::plugin_files_list,
            plugin_files::plugin_files_remove,
            plugin_files::plugin_files_usage,
            plugin_files::plugin_files_dir,
            settings::load_settings,
            settings::save_settings,
            llm_key::llm_set_key,
            llm_key::llm_key_status,
            llm_key::llm_clear_key,
            llm::llm_request,
            llm::llm_abort,
            llm::llm_probe,
            theme_file::theme_import,
            theme_file::theme_export,
            wallpaper::wallpaper_import,
            log_dir::open_log_dir,
            plugin_store::plugin_storage_get,
            plugin_store::plugin_storage_set,
            plugin_store::plugin_storage_keys,
            plugin_store::plugin_storage_clear,
            plugin_store::plugin_storage_flush
        ])
        .setup(|app| {
            app.manage(llm::LlmState::default());

            // 托盘建不起来不能让启动失败：降级为"关闭面板即退出"，并留下原因
            if let Err(err) = lifecycle::build_tray(app.handle()) {
                eprintln!("托盘创建失败，关闭面板将直接退出应用: {err}");
            }

            // 插件数据：一个进程一份内存副本，后台线程负责防抖落盘（§8.5.2）
            let data_dir = app.path().app_data_dir()?;
            app.manage(plugin_store::PluginManager::new(
                data_dir.join("plugin-data"),
            ));
            plugin_store::spawn_flusher(app.handle().clone());

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app, event| {
        // 正常退出时同步落盘；被强杀最多丢最近 400ms 的写入，这是防抖的代价
        if let tauri::RunEvent::Exit = event {
            if let Some(manager) = app.try_state::<plugin_store::PluginManager>() {
                manager.flush_all();
            }
        }
    });
}
