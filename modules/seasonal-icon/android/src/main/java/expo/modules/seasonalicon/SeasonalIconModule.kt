package expo.modules.seasonalicon

import android.content.ComponentName
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Cambia el ícono del escritorio habilitando uno de los <activity-alias> "Launcher<Nombre>"
 * del manifiesto y deshabilitando los demás.
 */
class SeasonalIconModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SeasonalIcon")

    AsyncFunction("setIcon") { name: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val pm = context.packageManager

      @Suppress("DEPRECATION")
      val disabledFlag =
        if (Build.VERSION.SDK_INT >= 24) PackageManager.MATCH_DISABLED_COMPONENTS
        else PackageManager.GET_DISABLED_COMPONENTS
      @Suppress("DEPRECATION")
      val activities = pm.getPackageInfo(context.packageName, PackageManager.GET_ACTIVITIES or disabledFlag)
        .activities.orEmpty()

      val aliases = activities.filter { it.name.substringAfterLast('.').startsWith("Launcher") && it.targetActivity != null }
      val target = aliases.firstOrNull { it.name.endsWith(".Launcher$name") }
        ?: return@AsyncFunction false

      var changed = false
      // Primero se habilita el nuevo: la app nunca queda sin ícono
      for (alias in listOf(target) + aliases.filter { it.name != target.name }) {
        val component = ComponentName(context.packageName, alias.name)
        val enabled = when (pm.getComponentEnabledSetting(component)) {
          PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
          PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> alias.enabled
          else -> false
        }
        val wanted = alias.name == target.name
        if (enabled == wanted) continue
        pm.setComponentEnabledSetting(
          component,
          if (wanted) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
          else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP
        )
        changed = true
      }
      return@AsyncFunction changed
    }
  }
}
