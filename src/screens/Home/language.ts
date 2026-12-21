export const homeLanguage = {
  es: {
    // Header
    header: {
      title: 'Mis Eventos',
      friends: 'Amigos',
      logout: 'Cerrar sesión'
    },
    
    // Search
    search: {
      placeholder: 'Buscar eventos...'
    },
    
    // Metrics
    metrics: {
      active: 'Activos',
      locked: 'Bloqueados',
      archived: 'Cerrados'
    },
    
    // Actions
    actions: {
      createEvent: 'Crear Evento',
      refresh: 'Actualizar',
      archive: 'Archivar',
      delete: 'Eliminar',
      edit: 'Editar',
      cancel: 'Cancelar',
      success: 'Éxito',
      error: 'Error',
      ok: 'OK'
    },
    
    // Empty State
    emptyState: {
      noEvents: 'No tienes eventos aún',
      noSearchResults: 'No se encontraron eventos',
      createFirstEvent: 'Crea tu primer evento y comienza a dividir gastos',
      tryOtherSearch: 'Intenta con otros términos de búsqueda',
      createEventButton: 'Crear Evento'
    },
    
    // Alerts
    alerts: {
      archiveTitle: 'Archivar Evento',
      archiveMessage: '¿Deseas archivar el evento "{{eventName}}"? Podrás restaurarlo después.',
      archiveSuccess: 'Evento archivado correctamente',
      deleteTitle: '⚠️ Eliminar Evento',
      deleteMessage: '¿Estás seguro de que quieres eliminar "{{eventName}}"?\n\nEsta acción eliminará:\n• Todos los gastos\n• Todas las divisiones\n• Historial de pagos\n\nEsta acción NO se puede deshacer.',
      deleteSuccess: 'Evento eliminado correctamente',
      refreshError: 'No se pudieron cargar los eventos',
      archiveError: 'No se pudo archivar el evento',
      deleteError: 'No se pudo eliminar el evento'
    },
    
    // Logout
    logout: {
      title: 'Cerrar Sesión',
      message: '¿Estás seguro de que quieres cerrar sesión?',
      button: 'Cerrar Sesión'
    },

    // Tour FABs
    tourFabs: {
      splitty: 'Abre Splitty, tu asistente para crear eventos express.',
      add: 'Crea un nuevo evento manualmente.',
      profile: 'Accede a tu perfil y configuración.'
    },
    // QR Scanner
    qr: {
      scanButton: 'Escanear QR',
      scanTitle: 'Escanear Invitación QR',
      scanInstructions: 'Apuntá la cámara al código QR de invitación de SplitSmart',
      permissionRequired: 'Permiso de cámara requerido',
      permissionMessage: 'SplitSmart necesita acceso a la cámara para escanear códigos QR',
      grantPermission: 'Conceder Permiso',
      importConfirmTitle: 'Unirse al evento',
      importConfirmMessage: '¿Deseas agregar el evento "{name}" como {role}?',
      importRoleEditor: 'Editor',
      importRoleViewer: 'Solo Visualización',
      importSuccess: '¡Evento agregado!',
      importSuccessMessage: 'El evento "{name}" ya está en tu lista',
      importError: 'Error al importar el evento',
      invalidQR: 'QR inválido. Solo se aceptan invitaciones de SplitSmart',
      fetchingShare: 'Obteniendo datos del evento desde la nube. ¿Continuar?',
      shareNotFound: 'Este QR ya no está disponible o fue eliminado por el dueño.',
      enterCodeButton: 'Ingresar código',
      joinButton: 'Unirme a un evento',
      joinMessage: 'Escaneá el QR o ingresá el código que te compartieron.',
      enterCodeTitle: 'Ingresar código de invitación',
      enterCodeDesc: 'Escribí el código de 8 caracteres que aparece junto al QR para vincularte al evento.',
      enterCodePlaceholder: 'Ej: A7K2M9QP',
      enterCodeSubmit: 'Vincular',
      codeNotFound: 'Código inválido, expirado o eliminado por el dueño.',
      progressTitle: 'Importando evento',
      stepEvent: 'Evento',
      stepParticipants: 'Participantes',
      stepExpenses: 'Gastos y repartos',
      stepSettlements: 'Pagadores y liquidaciones',
      stepOrganization: 'Organización (actividades)',
      stepCollaborator: 'Registro como colaborador',
      stepSync: 'Sincronización con la nube',
      stepVerify: 'Verificación de integridad',
      errNoSession: 'Sin sesión en la nube: iniciá sesión online para que tus cambios se suban.',
      errOwnEvent: 'Este evento ya es tuyo en este dispositivo, no hace falta unirse.',
      cloudRequiredTitle: 'Solo con cuenta de Google',
      cloudRequiredDesc: 'Unirte a un evento (QR o código) consulta la nube. Solo se habilita cuando iniciás sesión con tu cuenta de Google.',
      progressClose: 'Cerrar',
      progressOpen: 'Abrir evento',
      stepNotIncluded: 'No incluido en el QR/código',
    }
  },
  
  en: {
    // Header
    header: {
      title: 'My Events',
      friends: 'Friends',
      logout: 'Sign out'
    },
    
    // Search
    search: {
      placeholder: 'Search events...'
    },
    
    // Metrics
    metrics: {
      active: 'Active',
      locked: 'Locked',
      archived: 'Closed'
    },    // Actions
    actions: {
      createEvent: 'Create Event',
      refresh: 'Refresh',
      archive: 'Archive',
      delete: 'Delete',
      edit: 'Edit',
      cancel: 'Cancel',
      success: 'Success',
      error: 'Error',
      ok: 'OK'
    },
    
    // Empty State
    emptyState: {
      noEvents: 'You don\'t have any events yet',
      noSearchResults: 'No events found',
      createFirstEvent: 'Create your first event and start splitting expenses',
      tryOtherSearch: 'Try other search terms',
      createEventButton: 'Create Event'
    },
    
    // Alerts
    alerts: {
      archiveTitle: 'Archive Event',
      archiveMessage: 'Do you want to archive the event "{{eventName}}"? You can restore it later.',
      archiveSuccess: 'Event archived successfully',
      deleteTitle: '⚠️ Delete Event',
      deleteMessage: 'Are you sure you want to delete "{{eventName}}"?\n\nThis action will delete:\n• All expenses\n• All splits\n• Payment history\n\nThis action CANNOT be undone.',
      deleteSuccess: 'Event deleted successfully',
      refreshError: 'Could not load events',
      archiveError: 'Could not archive event',
      deleteError: 'Could not delete event'
    },
    
    // Logout
    logout: {
      title: 'Sign Out',
      message: 'Are you sure you want to sign out?',
      button: 'Sign Out'
    },

    // Tour FABs
    tourFabs: {
      splitty: 'Opens Splitty, your assistant for creating express events.',
      add: 'Creates a new event manually.',
      profile: 'Access your profile and settings.'
    },
    // QR Scanner
    qr: {
      scanButton: 'Scan QR',
      scanTitle: 'Scan QR Invitation',
      scanInstructions: 'Point the camera at a SplitSmart QR invitation code',
      permissionRequired: 'Camera permission required',
      permissionMessage: 'SplitSmart needs camera access to scan QR codes',
      grantPermission: 'Grant Permission',
      importConfirmTitle: 'Join event',
      importConfirmMessage: 'Do you want to add the event "{name}" as {role}?',
      importRoleEditor: 'Editor',
      importRoleViewer: 'View Only',
      importSuccess: 'Event added!',
      importSuccessMessage: 'The event "{name}" is now in your list',
      importError: 'Error importing event',
      invalidQR: 'Invalid QR. Only SplitSmart invitations are accepted',
      fetchingShare: 'Fetching event data from the cloud. Continue?',
      shareNotFound: 'This QR is no longer available or was deleted by the owner.',
      enterCodeButton: 'Enter code',
      joinButton: 'Join an event',
      joinMessage: 'Scan the QR or enter the code they shared with you.',
      enterCodeTitle: 'Enter invitation code',
      enterCodeDesc: 'Type the 8-character code shown next to the QR to join the event.',
      enterCodePlaceholder: 'e.g. A7K2M9QP',
      enterCodeSubmit: 'Link',
      codeNotFound: 'Invalid, expired or deleted code.',
      progressTitle: 'Importing event',
      stepEvent: 'Event',
      stepParticipants: 'Participants',
      stepExpenses: 'Expenses and splits',
      stepSettlements: 'Payers and settlements',
      stepOrganization: 'Organization (activities)',
      stepCollaborator: 'Collaborator registration',
      stepSync: 'Cloud sync',
      stepVerify: 'Integrity check',
      errNoSession: 'No cloud session: sign in online so your changes get uploaded.',
      errOwnEvent: 'This event is already yours on this device, no need to join.',
      cloudRequiredTitle: 'Google account required',
      cloudRequiredDesc: 'Joining an event (QR or code) uses the cloud. It is only enabled when you sign in with your Google account.',
      progressClose: 'Close',
      progressOpen: 'Open event',
      stepNotIncluded: 'Not included in QR/code',
    }
  },
  
  pt: {
    // Header
    header: {
      title: 'Meus Eventos',
      friends: 'Amigos',
      logout: 'Sair'
    },
    
    // Search
    search: {
      placeholder: 'Buscar eventos...'
    },
    
    // Metrics
    metrics: {
      active: 'Ativos',
      locked: 'Bloqueados',
      archived: 'Fechados'
    },
    
    // Actions
    actions: {
      createEvent: 'Criar Evento',
      refresh: 'Atualizar',
      archive: 'Arquivar',
      delete: 'Excluir',
      edit: 'Editar',
      cancel: 'Cancelar',
      success: 'Sucesso',
      error: 'Erro',
      ok: 'OK'
    },
    
    // Empty State
    emptyState: {
      noEvents: 'Você ainda não tem eventos',
      noSearchResults: 'Nenhum evento encontrado',
      createFirstEvent: 'Crie seu primeiro evento e comece a dividir despesas',
      tryOtherSearch: 'Tente outros termos de busca',
      createEventButton: 'Criar Evento'
    },
    
    // Alerts
    alerts: {
      archiveTitle: 'Arquivar Evento',
      archiveMessage: 'Deseja arquivar o evento "{{eventName}}"? Você pode restaurá-lo depois.',
      archiveSuccess: 'Evento arquivado com sucesso',
      deleteTitle: '⚠️ Excluir Evento',
      deleteMessage: 'Tem certeza que deseja excluir "{{eventName}}"?\n\nEsta ação excluirá:\n• Todas as despesas\n• Todas as divisões\n• Histórico de pagamentos\n\nEsta ação NÃO pode ser desfeita.',
      deleteSuccess: 'Evento excluído com sucesso',
      refreshError: 'Não foi possível carregar os eventos',
      archiveError: 'Não foi possível arquivar o evento',
      deleteError: 'Não foi possível excluir o evento'
    },
    
    // Logout
    logout: {
      title: 'Encerrar Sessão',
      message: 'Tem certeza que deseja encerrar a sessão?',
      button: 'Encerrar Sessão'
    },

    // Tour FABs
    tourFabs: {
      splitty: 'Abre o Splitty, seu assistente para criar eventos express.',
      add: 'Cria um novo evento manualmente.',
      profile: 'Acesse seu perfil e configurações.'
    },
    // QR Scanner
    qr: {
      scanButton: 'Escanear QR',
      scanTitle: 'Escanear Convite QR',
      scanInstructions: 'Aponte a câmera para o código QR de convite do SplitSmart',
      permissionRequired: 'Permissão de câmera necessária',
      permissionMessage: 'SplitSmart precisa de acesso à câmera para escanear códigos QR',
      grantPermission: 'Conceder Permissão',
      importConfirmTitle: 'Entrar no evento',
      importConfirmMessage: 'Deseja adicionar o evento "{name}" como {role}?',
      importRoleEditor: 'Editor',
      importRoleViewer: 'Somente Visualização',
      importSuccess: 'Evento adicionado!',
      importSuccessMessage: 'O evento "{name}" já está na sua lista',
      importError: 'Erro ao importar o evento',
      invalidQR: 'QR inválido. Apenas convites do SplitSmart são aceitos',
      fetchingShare: 'Buscando dados do evento na nuvem. Continuar?',
      shareNotFound: 'Este QR não está mais disponível ou foi excluído pelo proprietário.',
      enterCodeButton: 'Inserir código',
      joinButton: 'Entrar em um evento',
      joinMessage: 'Escaneie o QR ou digite o código que compartilharam com você.',
      enterCodeTitle: 'Inserir código de convite',
      enterCodeDesc: 'Digite o código de 8 caracteres exibido ao lado do QR para entrar no evento.',
      enterCodePlaceholder: 'Ex: A7K2M9QP',
      enterCodeSubmit: 'Vincular',
      codeNotFound: 'Código inválido, expirado ou excluído pelo proprietário.',
      progressTitle: 'Importando evento',
      stepEvent: 'Evento',
      stepParticipants: 'Participantes',
      stepExpenses: 'Despesas e divisões',
      stepSettlements: 'Pagadores e liquidações',
      stepOrganization: 'Organização (atividades)',
      stepCollaborator: 'Registro como colaborador',
      stepSync: 'Sincronização com a nuvem',
      stepVerify: 'Verificação de integridade',
      errNoSession: 'Sem sessão na nuvem: entre online para que suas alterações sejam enviadas.',
      errOwnEvent: 'Este evento já é seu neste dispositivo, não é preciso entrar.',
      cloudRequiredTitle: 'Conta Google necessária',
      cloudRequiredDesc: 'Entrar em um evento (QR ou código) usa a nuvem. Só é habilitado quando você entra com sua conta Google.',
      progressClose: 'Fechar',
      progressOpen: 'Abrir evento',
      stepNotIncluded: 'Não incluído no QR/código',
    }
  }
};